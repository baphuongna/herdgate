/* Adapted from Affect UI (illustrations/agent-team demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { AgentTeam, type AgentTeamMember } from "./index";
import "./demo.css";

/** Local preview: the exact team from the upstream page. */
const MEMBERS: [AgentTeamMember, AgentTeamMember, AgentTeamMember] = [
  { role: "Lead Researcher", avatar: "/avatars/lena.jpg", tools: ["linkedin", "hubspot"] },
  { role: "Inbound Qualifier", avatar: "/avatars/theo.jpg", tools: ["hubspot", "slack"] },
  { role: "Outbound SDR", avatar: "/avatars/noah.jpg", tools: ["gmail", "salesforce"] },
];

export function AgentTeamDemo() {
  return (
    <div className="agent-team-demo">
      <AgentTeam members={MEMBERS} />
    </div>
  );
}

export default AgentTeamDemo;
