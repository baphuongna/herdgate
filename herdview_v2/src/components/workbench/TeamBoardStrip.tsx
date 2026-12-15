"use client";

/*
 * The team strip over a team member's terminal (ticket 07, sketch B): the board's one line, one chip per member
 * (state + last label), the gate's state. The terminal stays the centre: the strip is one line by default and
 * opens into the member table on demand. On a phone it is the chips alone, scrolling sideways.
 */
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { Badge } from "@tavrix/components/badge";
import { boardLineOf, budgetLabelOf, memberStateWord, memberTone, tokensOf, type MemberTone } from "@/lib/client/teams-model";
import type { TeamMember, TeamSummary } from "@/lib/protocol/teams";
import { useT } from "@/lib/i18n";
import { ArrowDown01Icon, Icon } from "@/screens/app-shell";
import { LabelChip, RoleChip } from "@/components/shell/TeamChips";

const DOT: Record<MemberTone, string> = {
  running: "bg-(--aui-info)",
  waiting: "bg-(--aui-warning)",
  idle: "bg-(--aui-muted)",
  off: "border border-(--aui-muted) bg-transparent",
};

function MemberChip({ member, current }: { readonly member: TeamMember; readonly current: boolean }) {
  return (
    <span
      data-testid={TESTID.teams.stripChip}
      data-member={member.name}
      data-current={current || undefined}
      className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-(--aui-radius-sm) border px-1.5 font-mono text-(length:--aui-text-11) ${
        current ? "border-(--aui-ink) text-(--aui-ink)" : "border-(--aui-border) text-(--aui-text)"
      }`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${DOT[memberTone(member)]}`} />
      <span>{member.name}</span>
      {member.lastLabel ? <LabelChip label={member.lastLabel} short /> : null}
    </span>
  );
}

/** The team's token budget as `used/limit`, red when over; a paused chip when a member is paused by the budget or by control. */
function BudgetMeter({ team }: { readonly team: TeamSummary }) {
  const { t } = useT();
  const { budget } = team;
  const label = budgetLabelOf(budget);
  const share = budget.limit && budget.used !== null ? Math.min(100, (budget.used / budget.limit) * 100) : null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {label ? (
        <span
          data-testid={TESTID.teams.budget}
          data-over={budget.over || undefined}
          title={budget.over ? t("teams.budgetOver") : t("teams.budgetLabel")}
          className={`inline-flex items-center gap-1.5 font-mono text-(length:--aui-text-11) ${budget.over ? "text-(--aui-danger)" : "text-(--aui-muted)"}`}
        >
          <span>{t("teams.budgetLabel")}</span>
          <span>{label}</span>
          {share !== null ? (
            <span role="meter" aria-label={t("teams.budgetLabel")} aria-valuemin={0} aria-valuemax={budget.limit ?? undefined} aria-valuenow={budget.used ?? undefined} className="relative h-1 w-12 overflow-hidden rounded-full bg-(--aui-subtle)">
              <span className={`absolute inset-y-0 left-0 ${budget.over ? "bg-(--aui-danger)" : "bg-(--aui-info)"}`} style={{ width: `${share}%` }} />
            </span>
          ) : null}
        </span>
      ) : null}
      {budget.paused ? <Badge tone="warning" size="sm" data-testid={TESTID.teams.paused}>{t("teams.paused")}</Badge> : null}
    </span>
  );
}

export function TeamBoardStrip({ team, member, phone }: { readonly team: TeamSummary; readonly member: TeamMember; readonly phone: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const people = [team.lead, ...team.members].filter((m): m is TeamMember => m !== null && m.state !== "retired");
  const gate = team.gate.total === 0
    ? t("teams.gateNone")
    : t("teams.gate", { passed: team.gate.passed, total: team.gate.total }) + (team.gate.failed ? ` · ${t("teams.gateFailed", { n: team.gate.failed })}` : "");

  const chips = (
    <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
      {people.map((m) => <MemberChip key={m.member} member={m} current={m.member === member.member} />)}
    </div>
  );

  if (phone) {
    return (
      <div data-testid={TESTID.teams.strip} className="flex shrink-0 items-center gap-1.5 border-b border-(--aui-border) bg-(--aui-surface) px-2 py-1">
        {chips}
        <BudgetMeter team={team} />
      </div>
    );
  }

  return (
    <div data-testid={TESTID.teams.strip} className="shrink-0 border-b border-(--aui-border) bg-(--aui-surface) text-(length:--aui-text-12)">
      <div className="flex min-h-8 items-center gap-2 px-3 py-1">
        <span data-testid={TESTID.teams.stripLine} className="min-w-0 shrink truncate font-mono text-(length:--aui-text-11) text-(--aui-muted)">
          {boardLineOf(team)}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-3">
          <BudgetMeter team={team} />
          <span className="text-(length:--aui-text-11) text-(--aui-muted)">{gate}</span>
        </span>
        <button
          type="button"
          data-testid={TESTID.teams.stripToggle}
          aria-expanded={open}
          aria-label={open ? t("teams.stripLess") : t("teams.stripMore")}
          onClick={() => setOpen((v) => !v)}
          className="grid size-6 shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
        >
          <span className={`transition-transform ${open ? "rotate-180" : ""}`}><Icon icon={ArrowDown01Icon} size={14} /></span>
        </button>
      </div>
      {open ? (
        <table data-testid={TESTID.teams.stripTable} className="w-full border-t border-(--aui-border) font-mono text-(length:--aui-text-11)">
          <thead className="text-left text-(--aui-muted)">
            <tr>
              <th className="px-3 py-1 font-medium">{t("teams.colMember")}</th>
              <th className="px-2 py-1 font-medium">{t("teams.colState")}</th>
              <th className="px-2 py-1 font-medium">{t("teams.colLast")}</th>
              <th className="px-2 py-1 font-medium">{t("teams.colTask")}</th>
              <th className="px-2 py-1 font-medium">{t("teams.colWaiting")}</th>
            </tr>
          </thead>
          <tbody>
            {people.map((m) => (
              <tr key={m.member} data-current={m.member === member.member || undefined} className="border-t border-(--aui-border) data-[current]:bg-(--aui-subtle)">
                <td className="px-3 py-1">
                  <span className="inline-flex items-center gap-1.5">{m.name}{m.role !== "peer" ? <RoleChip role={m.role} /> : null}</span>
                </td>
                <td className="px-2 py-1 text-(--aui-muted)">{memberStateWord(m)}</td>
                <td className="px-2 py-1">{m.lastLabel ? <LabelChip label={m.lastLabel} /> : "—"}</td>
                <td className="max-w-[24ch] truncate px-2 py-1 text-(--aui-muted)">{m.task ? `${m.task}${m.taskState ? ` · ${m.taskState}` : ""}` : "—"}</td>
                <td className="px-2 py-1 text-(--aui-muted)">{m.waiting.length ? m.waiting.map((w) => `${w.msgId.slice(0, 4)} → ${w.on}`).join(", ") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="px-3 pb-1.5">{chips}</div>
      )}
    </div>
  );
}
