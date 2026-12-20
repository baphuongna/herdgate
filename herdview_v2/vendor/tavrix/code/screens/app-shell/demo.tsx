"use client";

import "./demo.css";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AppShell, EmptyState, sampleArtifacts, sampleSources } from "./index";

const CANVAS_W = 1440;

/**
 * A fixed 1440 × 900 canvas scaled to the stage's width, like the upstream site's `.screen-stage__canvas`
 * (transform: scale, origin top left; the stage keeps the 1440:900 ratio). Copy it into other screens' demos,
 * or import it from here. `data-screen-canvas` lets measuring scripts set `transform: none`.
 */
export function ScreenStage({ children, height = 900 }: { children: ReactNode; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / CANVAS_W);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="screen-stage" style={{ aspectRatio: `${CANVAS_W} / ${height}` }}>
      {scale > 0 && (
        <div className="screen-stage__canvas" data-screen-canvas="" style={{ width: CANVAS_W, height, transform: `scale(${scale})` }}>
          {children}
        </div>
      )}
    </div>
  );
}

/* Which screen a sidebar label opens – upstream's preview navigates between its screens the same way */
const SCREEN_BY_LABEL: Record<string, string> = {
  "New chat": "assistant-home",
  Folders: "files",
  Integrations: "integrations",
  Board: "kanban",
  Chat: "agent-chat",
  Companies: "crm",
  Revenue: "analytics",
  Analytics: "analytics",
  Runs: "agent-run",
  Evals: "evals",
  Thread: "agent-thread",
  Tasks: "agent-tasks",
  Memory: "agent-memory",
  Permissions: "agent-permissions",
  Usage: "agent-usage",
  Activity: "agent-activity",
  Schedules: "agent-schedules",
  Skills: "agent-skills",
  Agents: "agents",
  "Agent Inbox": "inbox",
  "Agent Orchestration": "agent-orchestration",
  Settings: "settings-profile",
  Profile: "settings-profile",
  General: "settings-general",
  Security: "settings-security",
  Models: "settings-models",
  Notifications: "settings-notifications",
  Privacy: "settings-privacy",
  Preferences: "settings-preferences",
  Members: "settings-members",
  Billing: "settings-subscription",
  "Back to app": "assistant-home",
  "Onboarding: Website": "onboarding-website",
  "Onboarding: Brand": "onboarding-brand",
  "Onboarding: Tone": "onboarding-tone",
  "Onboarding: Ready": "onboarding-ready",
};
const FOLDERS = ["Q3 Campaign", "Brand assets", "Hiring", "Research"];

/** onNavigate for screen demos: opens the catalog page of the screen a label stands for (projects open "folder") */
export function useScreenNavigate() {
  const router = useRouter();
  return (label: string, query?: Record<string, string>) => {
    const isFolder = FOLDERS.includes(label);
    const id = SCREEN_BY_LABEL[label] ?? (isFolder ? "folder" : null);
    if (!id) return;
    const search = new URLSearchParams({ ...(isFolder ? { folder: label } : {}), ...query }).toString();
    router.push(`/screens/${id}${search ? `?${search}` : ""}`);
  };
}

export default function AppShellDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      <AppShell
        layout="inset"
        active="New chat"
        onNavigate={navigate}
        workArea={{ artifacts: sampleArtifacts, newTab: { sources: sampleSources } }}
      >
        <div className="ui-as-center">
          <EmptyState
            bare
            title="Your page goes here"
            text="The shell brings both sidebars and the scroll container – put any screen inside."
          />
        </div>
      </AppShell>
    </ScreenStage>
  );
}
