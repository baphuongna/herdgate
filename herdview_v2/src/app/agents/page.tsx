import { AgentsRedirect } from "../../components/agents/AgentsRedirect.tsx";

// Ticket 02: `/agents` was folded into `/needs-you` (and subagents/review/release move to Activity & AgentSidePanel).
export default function Page() {
  return <AgentsRedirect />;
}
