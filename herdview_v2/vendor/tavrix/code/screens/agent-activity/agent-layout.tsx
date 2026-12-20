/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import type { ReactNode } from "react";
import {
  AnalyticsIcon,
  AppShell,
  CheckListIcon,
  SettingsIcon,
  type AppShellProps,
  type HugeIcon,
  type ShellNavGroup,
  type ShellNavItem,
} from "../app-shell";
import { Calendar03Icon, Globe02Icon } from "../app-shell/icons";
import { Brain02Icon, InboxIcon, Message01Icon, Shield01Icon, Task01Icon } from "./icons";

/*
 * What the "Agent / …" screens share upstream. There is no shared chunk: each screen (Activity, Usage, Permissions,
 * Schedules, Tasks, Memory, …) repeats the same sidebar and, where it shows apps, the same connected apps. This file
 * holds one typed copy so the sibling screens can import it from "../agent-activity/agent-layout":
 *   – agentNav(inbox)  the menu: Thread, Inbox (count), Tasks, Memory
 *   – agentGroups(items) the "Workspace" section: Schedules, Activity, Usage, Permissions, Settings by default
 *     (Tasks and Memory upstream show only Settings there: agentGroups(["Settings"]))
 *   – AgentShell        the App Shell as these screens use it: that sidebar, workspace "Fieldwork" · "Pro · Personal",
 *     no side cards. Every AppShell prop can still be passed and wins.
 *   – agentApps, AgentApp  the apps the agent works in (Gmail, Slack, GitHub, Google Drive, Stripe, Google Calendar,
 *     Web) with their brand logos; a logo is drawn on a white tile, `tile` gives a coloured tile instead, `icon` a glyph.
 */


/** Labels of the agent sidebar items (they match the catalog's screen navigation) */
export type AgentPage = "Thread" | "Inbox" | "Agents" | "Skills" | "Tasks" | "Memory" | "Schedules" | "Activity" | "Usage" | "Permissions" | "Settings";

/** The agent menu; `inbox` is the Inbox count (default 5, 0 or undefined hides it) */
export function agentNav(inbox: number | undefined = 5): ShellNavItem[] {
  return [
    { label: "Thread", icon: Message01Icon },
    { label: "Inbox", icon: InboxIcon, count: inbox || undefined },
    { label: "Tasks", icon: CheckListIcon },
    { label: "Memory", icon: Brain02Icon },
  ];
}

const workspaceIcons = {
  Schedules: Calendar03Icon,
  Activity: Task01Icon,
  Usage: AnalyticsIcon,
  Permissions: Shield01Icon,
  Settings: SettingsIcon,
} satisfies Record<string, HugeIcon>;

export type AgentWorkspacePage = keyof typeof workspaceIcons;

/** The "Workspace" sidebar section with the given items (default all five) */
export function agentGroups(
  items: AgentWorkspacePage[] = ["Schedules", "Activity", "Usage", "Permissions", "Settings"],
): ShellNavGroup[] {
  return [{ label: "Workspace", items: items.map((label) => ({ label, icon: workspaceIcons[label] })) }];
}

export type AgentShellProps = Omit<AppShellProps, "active"> & {
  /** The agent page that is open – highlighted in the sidebar */
  active: AgentPage;
  /** Inbox count in the menu (default 5) */
  inbox?: number;
};

/**
 * The App Shell as the agent screens use it upstream: agentNav(inbox), agentGroups(), workspace "Fieldwork" with
 * "Pro · Personal", no side cards. Every AppShell prop can still be passed and wins over these defaults.
 */
export function AgentShell({ active, inbox = 5, children, ...props }: AgentShellProps) {
  return (
    <AppShell
      active={active}
      nav={agentNav(inbox)}
      groups={agentGroups()}
      workspace="Fieldwork"
      workspaceMeta="Pro · Personal"
      sideCards={false}
      {...props}
    >
      {children}
    </AppShell>
  );
}

/* ── Apps ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

/** An app the agent works in: a brand `logo` (white tile, or `tile` colour behind it) or a glyph `icon` */
export type AgentApp = { id: string; name: string; account?: string; logo?: ReactNode; tile?: string; icon?: HugeIcon };

const glyph = (d: string, fill: string) => (
  <svg viewBox="0 0 24 24" fill={fill} aria-hidden="true">
    <path d={d} />
  </svg>
);

function GmailLogo() {
  return (
    <svg viewBox="52 42 88 66" aria-hidden="true">
      <path fill="#4285F4" d="M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6" />
      <path fill="#34A853" d="M120 108h14c3.32 0 6-2.69 6-6V59l-20 15" />
      <path fill="#FBBC04" d="M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2" />
      <path fill="#EA4335" d="M72 74V48l24 18 24-18v26L96 92" />
      <path fill="#C5221F" d="M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2" />
    </svg>
  );
}

function SlackLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#E01E5A"
        d="M5.04 15.17a2.53 2.53 0 0 1-2.52 2.52A2.53 2.53 0 0 1 0 15.17a2.53 2.53 0 0 1 2.52-2.53h2.52zm1.27 0a2.53 2.53 0 0 1 2.53-2.53 2.53 2.53 0 0 1 2.52 2.53v6.31A2.53 2.53 0 0 1 8.84 24a2.53 2.53 0 0 1-2.53-2.52z"
      />
      <path
        fill="#36C5F0"
        d="M8.84 5.04a2.53 2.53 0 0 1-2.53-2.52A2.53 2.53 0 0 1 8.84 0a2.53 2.53 0 0 1 2.52 2.52v2.52zm0 1.27a2.53 2.53 0 0 1 2.52 2.53 2.53 2.53 0 0 1-2.52 2.52H2.52A2.53 2.53 0 0 1 0 8.84a2.53 2.53 0 0 1 2.52-2.53z"
      />
      <path
        fill="#2EB67D"
        d="M18.96 8.84a2.53 2.53 0 0 1 2.52-2.53A2.53 2.53 0 0 1 24 8.84a2.53 2.53 0 0 1-2.52 2.52h-2.52zm-1.27 0a2.53 2.53 0 0 1-2.53 2.52 2.53 2.53 0 0 1-2.52-2.52V2.52A2.53 2.53 0 0 1 15.16 0a2.53 2.53 0 0 1 2.53 2.52z"
      />
      <path
        fill="#ECB22E"
        d="M15.16 18.96a2.53 2.53 0 0 1 2.53 2.52A2.53 2.53 0 0 1 15.16 24a2.53 2.53 0 0 1-2.52-2.52v-2.52zm0-1.27a2.53 2.53 0 0 1-2.52-2.53 2.53 2.53 0 0 1 2.52-2.52h6.32A2.53 2.53 0 0 1 24 15.16a2.53 2.53 0 0 1-2.52 2.53z"
      />
    </svg>
  );
}

function DriveLogo() {
  return (
    <svg viewBox="0 0 87.3 78" aria-hidden="true">
      <path fill="#0066DA" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" />
      <path fill="#00AC47" d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z" />
      <path
        fill="#EA4335"
        d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
      />
      <path fill="#00832D" d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" />
      <path fill="#2684FC" d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" />
      <path
        fill="#FFBA00"
        d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
      />
    </svg>
  );
}

function CalendarLogo() {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <g transform="translate(3.75 3.75)">
        <path
          fill="#FFFFFF"
          d="M148.882 43.618l-47.368-5.263-57.895 5.263-5.264 52.632 5.263 52.632 52.632 6.579 52.632-6.579 5.263-53.947z"
        />
        <path
          fill="#1A73E8"
          d="M65.211 125.276c-3.934-2.658-6.658-6.539-8.145-11.671l9.132-3.763c.829 3.158 2.276 5.605 4.342 7.342 2.053 1.737 4.553 2.592 7.474 2.592 2.987 0 5.553-.908 7.697-2.724s3.224-4.132 3.224-6.934c0-2.868-1.132-5.211-3.395-7.026s-5.105-2.724-8.5-2.724h-5.276v-9.039H76.5c2.921 0 5.382-.789 7.382-2.368 2-1.579 3-3.737 3-6.487 0-2.447-.895-4.395-2.684-5.855s-4.053-2.197-6.803-2.197c-2.684 0-4.816.711-6.395 2.145s-2.724 3.197-3.447 5.276l-9.039-3.763c1.197-3.395 3.395-6.395 6.618-8.987 3.224-2.592 7.342-3.895 12.342-3.895 3.697 0 7.026.711 9.974 2.145 2.947 1.434 5.263 3.421 6.934 5.947 1.671 2.539 2.5 5.382 2.5 8.539 0 3.224-.776 5.947-2.329 8.184-1.553 2.237-3.461 3.947-5.724 5.145v.539c2.987 1.25 5.421 3.158 7.342 5.724 1.908 2.566 2.868 5.632 2.868 9.211s-.908 6.776-2.724 9.579c-1.816 2.803-4.329 5.013-7.513 6.618-3.197 1.605-6.789 2.421-10.776 2.421-4.618.013-8.881-1.316-12.815-3.974z"
        />
        <path fill="#1A73E8" d="M121.25 79.961l-9.974 7.25-5.013-7.605 17.987-12.974h6.895v61.197h-9.895z" />
        <path fill="#EA4335" d="M148.882 196.25l47.368-47.368-23.684-10.526-23.684 10.526-10.526 23.684z" />
        <path fill="#34A853" d="M33.092 172.566l10.526 23.684h105.263v-47.368H43.618z" />
        <path
          fill="#4285F4"
          d="M11.974-3.75C3.25-3.75-3.75 3.25-3.75 11.974v136.908l23.684 10.526 23.684-10.526V43.618h105.263l10.526-23.684L148.882-3.75z"
        />
        <path fill="#188038" d="M-3.75 148.882v31.579c0 8.724 7.066 15.789 15.789 15.789h31.579v-47.368z" />
        <path fill="#FBBC04" d="M148.882 43.618v105.263h47.368V43.618l-23.684-10.526z" />
        <path fill="#1967D2" d="M196.25 43.618V11.974c0-8.724-7.066-15.789-15.789-15.789h-31.579v47.368z" />
      </g>
    </svg>
  );
}

const GITHUB =
  "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";
const STRIPE =
  "M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z";

/** The apps the agent works in, as the agent screens show them */
export const agentApps: AgentApp[] = [
  { id: "gmail", name: "Gmail", account: "alex@fieldwork.co", logo: <GmailLogo /> },
  { id: "slack", name: "Slack", account: "Fieldwork workspace", logo: <SlackLogo /> },
  { id: "github", name: "GitHub", account: "fieldwork-labs", logo: glyph(GITHUB, "#ffffff"), tile: "#171717" },
  { id: "drive", name: "Google Drive", account: "Shared drive · Clients", logo: <DriveLogo /> },
  { id: "stripe", name: "Stripe", account: "Fieldwork GmbH", logo: glyph(STRIPE, "#ffffff"), tile: "#635BFF" },
  { id: "calendar", name: "Google Calendar", account: "alex@fieldwork.co", logo: <CalendarLogo /> },
  { id: "web", name: "Web", account: "Browser", icon: Globe02Icon },
];
