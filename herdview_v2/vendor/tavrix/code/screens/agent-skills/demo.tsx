"use client";

import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentSkillsScreen } from "./index";

/*
 * Upstream's preview: the Skills screen on the 1440 × 900 canvas with its sample skills and Brand voice open. It
 * doesn't play itself. Navigation goes to the sibling screens and sends "Inbox" as "Agent Inbox".
 */
export default function AgentSkillsScreenDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      <AgentSkillsScreen onNavigate={(label) => navigate(label === "Inbox" ? "Agent Inbox" : label)} />
    </ScreenStage>
  );
}
