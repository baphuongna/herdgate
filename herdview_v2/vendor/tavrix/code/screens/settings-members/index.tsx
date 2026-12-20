/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "../../components/button";
import { Checkbox } from "../../components/checkbox";
import type { FilterValue } from "../../components/filter-menu";
import { TextField } from "../../components/text-field";
import {
  EmptyState,
  FilterButton,
  Icon,
  Loading,
  SearchField,
  ShellMenu,
  ShellPopover,
  Skeleton,
  Tabs,
  UserAdd01Icon,
  UserIcon,
  UserMultiple02Icon,
  useToast,
  type HugeIcon,
} from "../app-shell";
import {
  ArrowDown01Icon,
  Delete02Icon,
  Download04Icon,
  InformationCircleIcon,
  MoreHorizontalIcon,
  PlusSignIcon,
  Search01Icon,
  ViewIcon,
} from "../app-shell/icons";
import { UserGroupIcon } from "../crm/icons";
import { Mail01Icon } from "../kanban/icons";
import { Shield01Icon } from "../settings-general/settings-icons";
import { SettingsShell, SettingsSkeletonLine, type SettingsShellProps } from "../settings-profile/settings-rows";
import { focusAfterRemove } from "../settings-security/focus";

/*
 * Settings Members – who is in the workspace, in the settings shell. Members tab: an overview (members, seats of 10,
 * admins), a note pointing at Usage & limits, search + role filter, Export (CSV), an "Invite members" popover (email
 * + role radios), a bulk bar once rows are ticked (change role, remove, clear) and the members table (role and plan
 * menus per row, usage bar, "More" menu: resend / cancel invite, remove). Teams tab: the teams with their faces, New
 * team and Delete team. You can't remove yourself. Every change shows a toast.
 */

export const memberRoles = ["Admin", "Member", "Viewer"] as const;
export type MemberRole = (typeof memberRoles)[number];
export const memberPlans = ["Business", "Pro", "Free"] as const;
export type MemberPlan = (typeof memberPlans)[number];

export type WorkspaceMember = {
  id: string;
  /** Left out for people who were invited and haven't joined (the email shows instead) */
  name?: string;
  email: string;
  role: MemberRole;
  plan: MemberPlan;
  /** Share of this month's usage, 0–1 (orange from 0.8) */
  usage: number;
  /** Invited, hasn't joined yet */
  invited?: boolean;
};

export type WorkspaceTeam = {
  id: string;
  name: string;
  /** Member ids */
  members: string[];
};

export type SettingsMembersTab = "Members" | "Teams";

export type SettingsMembersScreenProps = Omit<SettingsShellProps, "active" | "children"> & {
  /** Initial members (default the six Acme people, one invited) */
  members?: WorkspaceMember[];
  /** Initial teams (default Product, Marketing, Engineering) */
  teams?: WorkspaceTeam[];
  /** Id of the signed-in member – marked "(You)" and can't be removed (default "alex") */
  me?: string;
  /** The tab that opens first (default "Members") */
  defaultTab?: SettingsMembersTab;
  /** Skeletons in place of the data */
  loading?: boolean;
  /** No members and no teams (the empty states) */
  empty?: boolean;
};

const sampleMembers: WorkspaceMember[] = [
  { id: "alex", name: "Alex Morgan", email: "alex@acme.com", role: "Admin", plan: "Business", usage: 0.68 },
  { id: "jonas", name: "Jonas Weber", email: "jonas@acme.com", role: "Admin", plan: "Business", usage: 0.42 },
  { id: "mara", name: "Mara Klein", email: "mara@acme.com", role: "Member", plan: "Pro", usage: 0.81 },
  { id: "lea", name: "Lea Braun", email: "lea@acme.com", role: "Member", plan: "Pro", usage: 0.23 },
  { id: "tom", name: "Tom Fischer", email: "tom@acme.com", role: "Viewer", plan: "Free", usage: 0.05 },
  { id: "sam", email: "sam@acme.com", role: "Member", plan: "Pro", usage: 0, invited: true },
];

const sampleTeams: WorkspaceTeam[] = [
  { id: "product", name: "Product", members: ["alex", "jonas", "mara"] },
  { id: "marketing", name: "Marketing", members: ["lea", "tom"] },
  { id: "engineering", name: "Engineering", members: ["jonas", "mara"] },
];

const roleIcons: Record<MemberRole, HugeIcon> = {
  Admin: Shield01Icon,
  Member: UserIcon,
  Viewer: ViewIcon,
};
const InviteIcon = UserAdd01Icon;
const TeamsIcon = UserMultiple02Icon;
const SEATS = 10;
const numbers = new Intl.NumberFormat("en-US");

/** The name, or the email while someone hasn't joined */
const displayName = (member: WorkspaceMember) => member.name?.trim() || member.email;

/** Up to two initials from the words that start with a letter, else the first character */
const initials = (member: WorkspaceMember) =>
  (
    (member.name ?? "")
      .trim()
      .split(/\s+/)
      .filter((word) => /^\p{L}/u.test(word))
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join("") ||
    Array.from(member.name?.trim() || member.email)[0] ||
    "?"
  ).toUpperCase();

/** The avatar's hue, from the member id */
const hue = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

/* Skeleton rows: name, email, role and plan widths (as upstream) */
const memberSkeletons: [number, number, number, number][] = [
  [84, 96, 40, 60],
  [88, 104, 40, 60],
  [76, 96, 52, 32],
  [68, 88, 52, 32],
  [80, 92, 44, 36],
  [100, 0, 52, 32],
];
/* Skeleton teams: name width, count width, faces */
const teamSkeletons: [number, number, number][] = [
  [56, 64, 3],
  [72, 64, 2],
  [88, 64, 2],
];

const csvCell = (value: string) => `"${value.replaceAll('"', '""')}"`;

export function SettingsMembersScreen({
  members: initialMembers = sampleMembers,
  teams: initialTeams = sampleTeams,
  me = "alex",
  defaultTab = "Members",
  loading,
  empty,
  ...shellProps
}: SettingsMembersScreenProps) {
  /* Prefix for the row menu ids, so two screens on one page don't share them */
  const uid = useId();
  const [tab, setTab] = useState<string>(defaultTab);
  const [members, setMembers] = useState<WorkspaceMember[]>(empty ? [] : initialMembers);
  const [teams, setTeams] = useState<WorkspaceTeam[]>(empty ? [] : initialTeams);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterValue>({});
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  // Switching between sample data and the empty state resets the lists (adjusting state during render, like upstream)
  const [wasEmpty, setWasEmpty] = useState(empty);
  if (wasEmpty !== empty) {
    setWasEmpty(empty);
    setMembers(empty ? [] : initialMembers);
    setTeams(empty ? [] : initialTeams);
    setPicked(new Set());
  }
  const [toast, showToast] = useToast();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<MemberRole>("Member");
  const inviteRef = useRef<HTMLButtonElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(0);

  const closeInvite = () => {
    const inside = inviteRef.current?.parentElement?.contains(document.activeElement);
    setInviteOpen(false);
    if (inside) setTimeout(() => inviteRef.current?.focus());
  };
  const onRolesKey = (e: KeyboardEvent<HTMLSpanElement>) => {
    const step =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = memberRoles[(memberRoles.indexOf(inviteRole) + step + memberRoles.length) % memberRoles.length];
    setInviteRole(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-role="${next}"]`)?.focus();
  };
  /** After a bulk action the bar goes away: focus the first row checkbox */
  const focusFirstCheck = () =>
    setTimeout(() => tableRef.current?.querySelector<HTMLInputElement>(".ui-smb-check input")?.focus());
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim());

  const invite = (e: FormEvent) => {
    e.preventDefault();
    if (!validEmail) return;
    const email = inviteEmail.trim().toLowerCase();
    if (members.some((m) => m.email === email)) {
      showToast(`${email} is already in the workspace`);
      return;
    }
    idRef.current += 1;
    setMembers((list) => [
      ...list,
      { id: `inv-${idRef.current}`, email, role: inviteRole, plan: "Pro", usage: 0, invited: true },
    ]);
    setInviteEmail("");
    closeInvite();
    showToast(`Invite sent to ${email}`);
  };
  const update = (id: string, change: Partial<WorkspaceMember>, message: string) => {
    setMembers((list) => list.map((m) => (m.id === id ? { ...m, ...change } : m)));
    showToast(message);
  };
  const remove = (ids: string[]) => {
    const gone = members.filter((m) => ids.includes(m.id) && m.id !== me);
    if (!gone.length) {
      showToast("You can't remove yourself");
      return;
    }
    const goneIds = new Set(gone.map((m) => m.id));
    setMembers((list) => list.filter((m) => !goneIds.has(m.id)));
    setTeams((list) => list.map((t) => ({ ...t, members: t.members.filter((id) => !goneIds.has(id)) })));
    setPicked(new Set());
    showToast(gone.length === 1 ? `${displayName(gone[0])} removed` : `${numbers.format(gone.length)} members removed`);
  };

  const roleFilter = filter.role ?? [];
  const needle = query.trim().toLowerCase();
  const shown = members
    .filter((m) => !roleFilter.length || roleFilter.includes(m.role))
    .filter((m) => `${m.name ?? ""} ${m.email}`.toLowerCase().includes(needle));
  const allPicked = shown.length > 0 && shown.every((m) => picked.has(m.id));
  const togglePick = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const active = members.filter((m) => !m.invited);
  const admins = members.filter((m) => m.role === "Admin").length;
  const byId = new Map(members.map((m) => [m.id, m]));

  const newTeam = () => {
    const names = new Set(teams.map((t) => t.name));
    let name = "New team";
    for (let n = 2; names.has(name); n++) name = `New team ${n}`;
    idRef.current += 1;
    setTeams((list) => [...list, { id: `team-${idRef.current}`, name, members: [me] }]);
    showToast(`${name} created`);
  };
  const exportCsv = () => {
    const csv = [
      ["Name", "Email", "Role", "Plan", "Status"],
      ...members.map((m) => [m.name ?? "", m.email, m.role, m.plan, m.invited ? "Invited" : "Active"]),
    ]
      .map((row) => row.map(csvCell).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "members.csv";
    link.click();
    URL.revokeObjectURL(url);
    showToast(`${numbers.format(members.length)} members exported`);
  };

  return (
    <SettingsShell active="Members" {...shellProps}>
      <div className="ui-as-page ui-smb">
        <h1 className="ui-as-page-title">Members &amp; teams</h1>
        <p className="ui-as-page-sub">
          Invite people, set what they can do and group them into teams. <a href="#learn-more">Learn more</a>
        </p>
        <div className="ui-smb-tabs">
          <Tabs items={["Members", "Teams"]} value={tab} onChange={setTab} />
        </div>
        {tab === "Members" ? (
          <div key="members" className="ui-smb-panel">
            {loading ? (
              <Loading label="Loading overview" className="ui-smb-stats">
                <div data-skel="">
                  <span>Members</span>
                  <b>
                    <SettingsSkeletonLine width={28} bar={14} />
                  </b>
                  <small>
                    <SettingsSkeletonLine width={104} bar={8} />
                  </small>
                </div>
                <div data-skel="">
                  <span>Seats</span>
                  <b>
                    <SettingsSkeletonLine width={64} bar={14} />
                  </b>
                  <span className="ui-smb-seats" aria-hidden="true" />
                </div>
                <div data-skel="">
                  <span>Admins</span>
                  <b>
                    <SettingsSkeletonLine width={20} bar={14} />
                  </b>
                  <small>Can invite, remove and bill</small>
                </div>
              </Loading>
            ) : (
              <section className="ui-smb-stats" aria-label="Overview">
                <div>
                  <span>Members</span>
                  <b>{numbers.format(members.length)}</b>
                  <small>
                    {numbers.format(active.length)} active
                    {members.length > active.length && ` · ${numbers.format(members.length - active.length)} invited`}
                  </small>
                </div>
                <div>
                  <span>Seats</span>
                  <b>
                    {numbers.format(members.length)} <i>of {numbers.format(SEATS)}</i>
                  </b>
                  <span className="ui-smb-seats" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, (members.length / SEATS) * 100)}%` }} />
                  </span>
                </div>
                <div>
                  <span>Admins</span>
                  <b>{numbers.format(admins)}</b>
                  <small>Can invite, remove and bill</small>
                </div>
              </section>
            )}
            <p className="ui-smb-note">
              <Icon icon={InformationCircleIcon} size={15} />
              <span>
                Extra usage and spending limits are set on{" "}
                <button type="button" onClick={() => shellProps.onNavigate?.("Usage & limits")}>
                  Usage &amp; limits
                </button>
                .
              </span>
            </p>
            <div className="ui-smb-toolbar">
              <SearchField placeholder="Search name or email" width={240} value={query} onChange={setQuery} />
              <FilterButton
                label="Role"
                groups={[{ id: "role", label: "Role", options: memberRoles.map((role) => ({ id: role, label: role })) }]}
                value={filter}
                onChange={setFilter}
                align="start"
              />
              <span className="ui-smb-toolbar__end">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon icon={Download04Icon} size={15} />}
                  disabled={loading || members.length === 0}
                  onClick={exportCsv}
                >
                  Export
                </Button>
                <span className="ui-as-anchor">
                  <Button
                    ref={inviteRef}
                    size="sm"
                    icon={<Icon icon={InviteIcon} size={15} />}
                    aria-expanded={inviteOpen}
                    disabled={loading}
                    onClick={() => setInviteOpen((open) => !open)}
                  >
                    Invite members
                  </Button>
                  <ShellPopover open={inviteOpen} onClose={closeInvite} align="end" className="ui-as-menu ui-smb-invite">
                    <form onSubmit={invite}>
                      <b>Invite to the workspace</b>
                      <span>They get an email with a link to join.</span>
                      <TextField
                        className="ui-smb-field"
                        autoFocus
                        type="email"
                        value={inviteEmail}
                        placeholder="name@company.com"
                        aria-label="Email address"
                        onChange={(e) => setInviteEmail(e.target.value)}
                      />
                      <span className="ui-smb-invite__roles" role="radiogroup" aria-label="Role" onKeyDown={onRolesKey}>
                        {memberRoles.map((role) => (
                          <button
                            key={role}
                            type="button"
                            role="radio"
                            data-role={role}
                            aria-checked={inviteRole === role}
                            tabIndex={inviteRole === role ? 0 : -1}
                            onClick={() => setInviteRole(role)}
                          >
                            {role}
                          </button>
                        ))}
                      </span>
                      <Button size="sm" type="submit" disabled={!validEmail}>
                        Send invite
                      </Button>
                    </form>
                  </ShellPopover>
                </span>
              </span>
            </div>
            {picked.size > 0 && (
              <div className="ui-smb-bulk">
                <b>{numbers.format(picked.size)} selected</b>
                <ShellMenu
                  items={memberRoles.map((role) => ({
                    label: role,
                    icon: roleIcons[role],
                    onSelect: () => {
                      setMembers((list) => list.map((m) => (picked.has(m.id) ? { ...m, role } : m)));
                      showToast(`${numbers.format(picked.size)} set to ${role}`);
                      setPicked(new Set());
                      focusFirstCheck();
                    },
                  }))}
                  trigger={({ open, toggle }) => (
                    <button type="button" className="ui-smb-bulk__btn" aria-expanded={open} onClick={toggle}>
                      Change role
                      <Icon icon={ArrowDown01Icon} size={13} />
                    </button>
                  )}
                />
                <button
                  type="button"
                  className="ui-smb-bulk__btn"
                  data-danger=""
                  onClick={() => {
                    remove([...picked]);
                    focusFirstCheck();
                  }}
                >
                  Remove
                </button>
                <button
                  type="button"
                  className="ui-smb-bulk__clear"
                  onClick={() => {
                    setPicked(new Set());
                    focusFirstCheck();
                  }}
                >
                  Clear
                </button>
              </div>
            )}
            {loading ? (
              <Loading label="Loading members" className="ui-smb-table">
                <div className="ui-smb-tr ui-smb-tr--head" data-skel="">
                  <span>
                    <Checkbox className="ui-smb-check" aria-label="Select all" checked={false} disabled onChange={() => {}} />
                  </span>
                  <span>Name</span>
                  <span>Role</span>
                  <span>Plan</span>
                  <span>Usage</span>
                  <span />
                </div>
                {memberSkeletons.map(([name, email, role, plan], i) => (
                  <div key={i} className="ui-smb-tr" data-skel="">
                    <span>
                      <Skeleton width={16} height={16} radius={4.5} />
                    </span>
                    <span className="ui-smb-person">
                      <Skeleton width={28} height={28} radius="50%" />
                      <span className="ui-smb-person__text">
                        <b>
                          <SettingsSkeletonLine width={name} />
                        </b>
                        {email > 0 && (
                          <small>
                            <SettingsSkeletonLine width={email} bar={8} />
                          </small>
                        )}
                      </span>
                    </span>
                    <span>
                      <Skeleton width={role} height={10} />
                    </span>
                    <span>
                      <Skeleton width={plan + 20} height={24} radius={6} />
                    </span>
                    <span className="ui-smb-usage">
                      <span className="ui-smb-usage__bar" />
                      <Skeleton width={24} height={8} />
                    </span>
                    <span />
                  </div>
                ))}
              </Loading>
            ) : members.length === 0 ? (
              <EmptyState
                icon={UserGroupIcon}
                title="No members yet"
                text="People you invite show up here with their role, plan and usage."
                action={
                  <Button variant="secondary" size="sm" icon={<Icon icon={InviteIcon} size={15} />} onClick={() => setInviteOpen(true)}>
                    Invite members
                  </Button>
                }
              />
            ) : shown.length === 0 ? (
              <EmptyState
                icon={Search01Icon}
                title="No one found"
                text={
                  query.trim()
                    ? `No one matches “${query.trim()}”${roleFilter.length ? " with this role" : ""}.`
                    : "No members have this role."
                }
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setQuery("");
                      setFilter({});
                    }}
                  >
                    Clear search
                  </Button>
                }
              />
            ) : (
              <div ref={tableRef} className="ui-smb-table" role="table" aria-label="Members">
                <div className="ui-smb-tr ui-smb-tr--head" role="row">
                  <span role="columnheader">
                    <Checkbox
                      className="ui-smb-check"
                      aria-label="Select all"
                      checked={allPicked}
                      indeterminate={picked.size > 0 && !allPicked}
                      onChange={() => setPicked(allPicked ? new Set() : new Set(shown.map((m) => m.id)))}
                    />
                  </span>
                  <span role="columnheader">Name</span>
                  <span role="columnheader">Role</span>
                  <span role="columnheader">Plan</span>
                  <span role="columnheader">Usage</span>
                  <span role="columnheader" aria-label="Actions" />
                </div>
                {shown.map((member, i) => {
                  const name = displayName(member);
                  return (
                    <div
                      key={member.id}
                      className="ui-smb-tr ui-as-rise"
                      role="row"
                      data-picked={picked.has(member.id) || undefined}
                      style={{ "--i": i } as CSSProperties}
                    >
                      <span role="cell">
                        <Checkbox
                          className="ui-smb-check"
                          aria-label={`Select ${name}`}
                          checked={picked.has(member.id)}
                          onChange={() => togglePick(member.id)}
                        />
                      </span>
                      <span role="cell" className="ui-smb-person">
                        <span className="ui-smb-avatar" style={{ "--h": hue(member.id) } as CSSProperties} aria-hidden="true">
                          {member.invited ? <Icon icon={Mail01Icon} size={13} /> : initials(member)}
                        </span>
                        <span className="ui-smb-person__text">
                          <b>
                            <span title={name}>{name}</span>
                            {member.id === me && <i>(You)</i>}
                            {member.invited && <em>Invited</em>}
                          </b>
                          {member.name && <small title={member.email}>{member.email}</small>}
                        </span>
                      </span>
                      <span role="cell">
                        <ShellMenu
                          items={memberRoles.map((role) => ({
                            label: role,
                            icon: roleIcons[role],
                            checked: member.role === role,
                            onSelect: () => {
                              if (member.role !== role) update(member.id, { role }, `${name} is now ${role}`);
                            },
                          }))}
                          trigger={({ open, toggle }) => (
                            <button
                              type="button"
                              className="ui-smb-pick"
                              aria-label={`Role of ${name}`}
                              aria-expanded={open}
                              onClick={toggle}
                            >
                              <Icon icon={roleIcons[member.role]} size={14} />
                              {member.role}
                            </button>
                          )}
                        />
                      </span>
                      <span role="cell">
                        <ShellMenu
                          items={memberPlans.map((plan) => ({
                            label: plan,
                            checked: member.plan === plan,
                            onSelect: () => {
                              if (member.plan !== plan) update(member.id, { plan }, `${name} moved to ${plan}`);
                            },
                          }))}
                          trigger={({ open, toggle }) => (
                            <button
                              type="button"
                              className="ui-smb-pick ui-smb-pick--chip"
                              data-plan={member.plan}
                              aria-label={`Plan of ${name}`}
                              aria-expanded={open}
                              onClick={toggle}
                            >
                              {member.plan}
                              <Icon icon={ArrowDown01Icon} size={12} />
                            </button>
                          )}
                        />
                      </span>
                      <span
                        role="cell"
                        className="ui-smb-usage"
                        title={member.invited ? "Hasn't joined yet" : `${Math.round(member.usage * 100)}% of this month's usage`}
                      >
                        {member.invited ? (
                          <small>—</small>
                        ) : (
                          <>
                            <span className="ui-smb-usage__bar" data-high={member.usage >= 0.8 || undefined}>
                              <i style={{ width: `${Math.round(Math.min(1, Math.max(0, member.usage)) * 100)}%` }} />
                            </span>
                            <small>{Math.round(member.usage * 100)}%</small>
                          </>
                        )}
                      </span>
                      <span role="cell">
                        <ShellMenu
                          align="end"
                          items={[
                            ...(member.invited
                              ? [
                                  {
                                    label: "Resend invite",
                                    icon: Mail01Icon,
                                    onSelect: () => showToast(`Invite sent again to ${member.email}`),
                                  },
                                ]
                              : []),
                            {
                              label: member.invited ? "Cancel invite" : "Remove from workspace",
                              icon: Delete02Icon,
                              danger: true,
                              onSelect: () => {
                                focusAfterRemove(document.getElementById(`${uid}member-more-${member.id}`), ".ui-smb-more");
                                remove([member.id]);
                              },
                            },
                          ]}
                          trigger={({ open, toggle }) => (
                            <button
                              type="button"
                              id={`${uid}member-more-${member.id}`}
                              className="ui-as-icon-btn ui-smb-more"
                              aria-label={`More for ${name}`}
                              aria-expanded={open}
                              onClick={toggle}
                            >
                              <Icon icon={MoreHorizontalIcon} size={15} />
                            </button>
                          )}
                        />
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div key="teams" className="ui-smb-panel">
            <div className="ui-smb-toolbar">
              {!loading && (
                <span className="ui-smb-count">{teams.length === 1 ? "1 team" : `${numbers.format(teams.length)} teams`}</span>
              )}
              <span className="ui-smb-toolbar__end">
                <Button size="sm" icon={<Icon icon={PlusSignIcon} size={15} />} disabled={loading} onClick={newTeam}>
                  New team
                </Button>
              </span>
            </div>
            {loading ? (
              <Loading label="Loading teams" className="ui-smb-table">
                {teamSkeletons.map(([name, count, faces], i) => (
                  <div key={i} className="ui-smb-team" data-skel="">
                    <Skeleton width={30} height={30} radius={8} />
                    <span className="ui-smb-person__text">
                      <b>
                        <SettingsSkeletonLine width={name} />
                      </b>
                      <small>
                        <SettingsSkeletonLine width={count} bar={8} />
                      </small>
                    </span>
                    <span className="ui-smb-faces">
                      {Array.from({ length: faces }, (_, face) => (
                        <Skeleton key={face} className="ui-smb-skel-face" width={26} height={26} radius="50%" />
                      ))}
                    </span>
                    <span className="ui-smb-skel-more" />
                  </div>
                ))}
              </Loading>
            ) : teams.length === 0 ? (
              <EmptyState
                icon={TeamsIcon}
                title="No teams yet"
                text="Teams group people, so you can add or change them together."
                action={
                  <Button variant="secondary" size="sm" icon={<Icon icon={PlusSignIcon} size={15} />} onClick={newTeam}>
                    New team
                  </Button>
                }
              />
            ) : (
              <div className="ui-smb-table" role="list" aria-label="Teams">
                {teams.map((team, i) => {
                  const people = team.members.map((id) => byId.get(id)).filter((m): m is WorkspaceMember => !!m);
                  return (
                    <div key={team.id} className="ui-smb-team ui-as-rise" role="listitem" style={{ "--i": i } as CSSProperties}>
                      <span className="ui-smb-team__mark" aria-hidden="true">
                        {Array.from(team.name)[0]?.toUpperCase()}
                      </span>
                      <span className="ui-smb-person__text">
                        <b title={team.name}>{team.name}</b>
                        <small>{people.length === 1 ? "1 member" : `${numbers.format(people.length)} members`}</small>
                      </span>
                      <span className="ui-smb-faces" role="img" aria-label={people.map(displayName).join(", ") || "No members"}>
                        {people.slice(0, 4).map((person) => (
                          <span
                            key={person.id}
                            className="ui-smb-avatar"
                            style={{ "--h": hue(person.id) } as CSSProperties}
                            title={displayName(person)}
                          >
                            {initials(person)}
                          </span>
                        ))}
                        {people.length > 4 && <span className="ui-smb-faces__more">+{people.length - 4}</span>}
                      </span>
                      <ShellMenu
                        align="end"
                        items={[
                          {
                            label: "Delete team",
                            icon: Delete02Icon,
                            danger: true,
                            onSelect: () => {
                              focusAfterRemove(document.getElementById(`${uid}team-more-${team.id}`), ".ui-smb-more");
                              setTeams((list) => list.filter((t) => t.id !== team.id));
                              showToast(`${team.name} deleted`);
                            },
                          },
                        ]}
                        trigger={({ open, toggle }) => (
                          <button
                            type="button"
                            id={`${uid}team-more-${team.id}`}
                            className="ui-as-icon-btn ui-smb-more"
                            aria-label={`More for ${team.name}`}
                            aria-expanded={open}
                            onClick={toggle}
                          >
                            <Icon icon={MoreHorizontalIcon} size={15} />
                          </button>
                        )}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      {toast}
    </SettingsShell>
  );
}
