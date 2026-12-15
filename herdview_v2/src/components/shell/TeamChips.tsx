"use client";

/*
 * The two chips a team member carries (ticket 07, sketch B): its role (SUP / LEAD / PEER) and the label of its last
 * finished turn as code parsed it (CANDIDATE / FINDINGS / BLOCKED / QUESTION / REOPEN_REQUEST / DEPENDENCY_REQUEST).
 * Both are the kit's badge; the label's tone says who it wants (LABEL_TONE). The full label is the accessible name.
 */
import { Badge } from "@tavrix/components/badge";
import { TESTID } from "../../../scripts/testids.ts";
import { LABEL_SHORT, LABEL_TONE, ROLE_SHORT } from "@/lib/client/teams-model";
import type { TeamRole, TurnLabel } from "@/lib/protocol/teams";

export function RoleChip({ role }: { readonly role: TeamRole }) {
  return (
    <Badge tone={role === "peer" ? "neutral" : "warning"} size="sm" data-testid={TESTID.teams.roleChip} data-role={role} className="shrink-0 font-mono tracking-[0.04em]">
      {ROLE_SHORT[role]}
    </Badge>
  );
}

export function LabelChip({ label, short = false }: { readonly label: TurnLabel; readonly short?: boolean }) {
  return (
    <Badge tone={LABEL_TONE[label]} size="sm" title={label} aria-label={label} data-testid={TESTID.teams.labelChip} data-label={label} className="shrink-0 font-mono tracking-[0.04em]">
      {short ? LABEL_SHORT[label] : label}
    </Badge>
  );
}
