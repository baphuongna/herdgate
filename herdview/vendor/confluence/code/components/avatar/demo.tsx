/* Adapted from Affect UI (components/avatar-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { Avatar, AvatarGroup } from "./index";

const picture = "/catalog/demo-avatar.svg";

/**
 * Local preview: the "Release 4.2" card from the upstream page – every avatar in one
 * place: pictures with status dots, soft initials, the agent's twinkling pixel mark,
 * a rounded-square workspace and an overlapping group ending in +N.
 */
export function AvatarDemo() {
  return (
    <div className="w-[27rem] max-w-full rounded-2xl border border-line bg-surface p-4 text-[13px]">
      <div className="flex items-center justify-between gap-3 pb-3">
        <span className="text-[15px] font-semibold tracking-tight">Release 4.2</span>
        <AvatarGroup size={24} max={4} total={9} aria-label="9 people on this release">
          <Avatar name="Mara Lindqvist" src={picture} seed="mara" />
          <Avatar kind="agent" name="Triage agent" seed="triage" working />
          <Avatar name="Priya Raman" seed="priya" />
          <Avatar name="Jonas Weber" src={picture} seed="jonas" />
        </AvatarGroup>
      </div>
      <ul className="space-y-3">
        <li className="flex items-center gap-2.5">
          <Avatar name="Mara Lindqvist" src={picture} seed="mara" status="online" />
          <span className="min-w-0">
            <span className="block truncate font-medium">Mara Lindqvist</span>
            <span className="block text-xs text-muted">Design lead</span>
          </span>
        </li>
        <li className="flex items-center gap-2.5">
          <Avatar name="Jonas Weber" src={picture} seed="jonas" status="away" />
          <span className="min-w-0">
            <span className="block truncate font-medium">Jonas Weber</span>
            <span className="block text-xs text-muted">Reviewing PR #482</span>
          </span>
        </li>
        <li className="flex items-center gap-2.5">
          <Avatar name="Priya Raman" seed="priya" status="busy" />
          <span className="min-w-0">
            <span className="block truncate font-medium">Priya Raman</span>
            <span className="block text-xs text-muted">In a call until 15:30</span>
          </span>
        </li>
        <li className="flex items-center gap-2.5">
          <Avatar name="Christopher Montgomery III" seed="cm" />
          <span className="min-w-0">
            <span className="block truncate font-medium">Christopher Montgomery III</span>
            <span className="block text-xs text-muted">Joined yesterday</span>
          </span>
        </li>
        <li className="flex items-center gap-2.5">
          <Avatar kind="agent" name="Triage agent" seed="triage" color="#a651f0" working />
          <span className="min-w-0">
            <span className="block truncate font-medium">Triage agent</span>
            <span className="block text-xs text-muted">Writing the summary for 14 tickets</span>
          </span>
        </li>
        <li className="flex items-center gap-2.5">
          <Avatar name="Northwind" seed="northwind" shape="square" />
          <span className="min-w-0 truncate">Northwind Workspace · 24 members</span>
        </li>
      </ul>
    </div>
  );
}

export default AvatarDemo;
