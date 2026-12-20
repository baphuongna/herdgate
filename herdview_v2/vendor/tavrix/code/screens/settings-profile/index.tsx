/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "../../components/button";
import { TextArea } from "../../components/text-area";
import { TextField } from "../../components/text-field";
import { Icon, PaintBoardIcon, Skeleton, useToast, type HugeIcon } from "../app-shell";
import { Calendar03Icon, Globe02Icon, InformationCircleIcon, SidebarLeftIcon_r as Cancel01Icon } from "../app-shell/icons";
import { Upload04Icon } from "../settings-general/settings-icons";
import { Briefcase01Icon, ChartIncreaseIcon, CodeIcon, Megaphone01Icon, PackageIcon, Settings02Icon } from "./icons";
import {
  SettingsCard,
  SettingsControl,
  SettingsHead,
  SettingsRow,
  SettingsSelect,
  SettingsShell,
  SettingsSkeletonArea,
  SettingsSkeletonCard,
  SettingsSkeletonControl,
  SettingsSkeletonLine,
  SettingsSkeletonRow,
  type SettingsShellProps,
} from "./settings-rows";

/*
 * Settings Profile – your own details in the settings shell: picture (upload / replace / remove, under 10 MB),
 * first and last name (saved on blur), role, email (read-only, "Change" sends a link), timezone and first day of
 * the week, personal context for the assistant and the password. Every save shows a toast.
 */

export const profileRoles = ["Engineering", "Design", "Product", "Marketing", "Sales", "Operations", "Other"] as const;
export type ProfileRole = (typeof profileRoles)[number];
export const profileTimezones = ["Europe/Vienna", "Europe/London", "America/New_York", "America/Los_Angeles", "Asia/Tokyo"] as const;
export const profileWeekStarts = ["Monday", "Sunday", "Saturday"] as const;

export type SettingsProfile = {
  firstName: string;
  lastName: string;
  email: string;
  /** One of profileRoles; unset shows "Choose your role" */
  role?: string;
  timezone: string;
  weekStart: string;
  /** Personal context added to the assistant's chats (up to 500 characters) */
  context: string;
  /** false: signs in with an email link ("Add password") */
  hasPassword: boolean;
  /** Image URL; without one the initials show */
  avatar?: string;
};

export type SettingsProfileScreenProps = Omit<SettingsShellProps, "active" | "children"> & {
  /** Initial values (default Alex Morgan, alex@acme.com) */
  profile?: SettingsProfile;
  /** Called with the whole profile after a change was saved (blur, picture, selects, context) */
  onSave?: (profile: SettingsProfile) => void;
  /** Skeleton cards in place of the data */
  loading?: boolean;
};

const roleIcons: Record<string, HugeIcon> = {
  Engineering: CodeIcon,
  Design: PaintBoardIcon,
  Product: PackageIcon,
  Marketing: Megaphone01Icon,
  Sales: ChartIncreaseIcon,
  Operations: Settings02Icon,
  Other: Briefcase01Icon,
};
const CONTEXT_MAX = 500;
const AVATAR_MAX_BYTES = 10 * 1024 * 1024;

const defaultProfile: SettingsProfile = {
  firstName: "Alex",
  lastName: "Morgan",
  email: "alex@acme.com",
  timezone: "Europe/Vienna",
  weekStart: "Monday",
  context: "",
  hasPassword: false,
};

const initials = (first: string, last: string) =>
  [first, last]
    .map((name) => Array.from(name.trim())[0] ?? "")
    .join("")
    .toUpperCase();

export function SettingsProfileScreen({ profile = defaultProfile, onSave, loading, ...shellProps }: SettingsProfileScreenProps) {
  const [draft, setDraft] = useState(profile);
  const savedRef = useRef(profile);
  const [toast, showToast] = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLButtonElement>(null);
  /* The object URL made for the uploaded picture: revoked when it's replaced or removed, and on unmount */
  const avatarUrlRef = useRef<string | null>(null);
  const setAvatarUrl = (url: string | null) => {
    if (avatarUrlRef.current) URL.revokeObjectURL(avatarUrlRef.current);
    avatarUrlRef.current = url;
  };
  useEffect(
    () => () => {
      if (avatarUrlRef.current) URL.revokeObjectURL(avatarUrlRef.current);
      avatarUrlRef.current = null;
    },
    [],
  );

  const set = (key: "firstName" | "lastName" | "context", value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const save = (next: SettingsProfile = draft, message = "Profile updated") => {
    if (JSON.stringify(next) !== JSON.stringify(savedRef.current)) {
      savedRef.current = next;
      onSave?.(next);
      showToast(message);
    }
  };
  const setAndSave = <K extends "avatar" | "role" | "timezone" | "weekStart">(key: K, value: SettingsProfile[K]) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    save(next);
  };
  const pickAvatar = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > AVATAR_MAX_BYTES) {
      showToast("Pick an image under 10 MB");
      return;
    }
    const url = URL.createObjectURL(file);
    setAvatarUrl(url);
    setAndSave("avatar", url);
  };
  const fullName = `${draft.firstName} ${draft.lastName}`.trim();

  return (
    <SettingsShell active="Profile" user={{ name: fullName || "You", avatar: draft.avatar }} {...shellProps}>
      <div className="ui-as-page ui-sp">
        <h1 className="ui-as-page-title">Profile</h1>
        <p className="ui-as-page-sub">
          Manage your personal details. <a href="#learn-more">Learn more</a>
        </p>
        <p className="ui-sp-note">
          <Icon icon={InformationCircleIcon} size={15} />
          Changes to your profile apply to all of your workspaces.
        </p>
        {loading ? (
          <SettingsSkeletonCard label="Loading profile">
            <SettingsSkeletonRow
              title="Profile picture"
              note="PNG, JPEG or GIF, under 10 MB"
              control={
                <SettingsControl>
                  <Skeleton width={40} height={40} radius="50%" />
                  <Button size="sm" variant="secondary" icon={<Icon icon={Upload04Icon} size={15} />} disabled>
                    Upload
                  </Button>
                </SettingsControl>
              }
            />
            <SettingsSkeletonRow title="First name" control={<SettingsSkeletonControl className="ui-sp-field" />} />
            <SettingsSkeletonRow title="Last name" control={<SettingsSkeletonControl className="ui-sp-field" />} />
            <SettingsSkeletonRow
              title="Role"
              note="Helps tailor suggestions to your work"
              control={<SettingsSkeletonControl className="ui-sp-field" />}
            />
            <SettingsSkeletonRow
              title="Email"
              control={
                <SettingsControl>
                  <SettingsSkeletonControl className="ui-sp-field ui-sp-field--quiet" />
                  <Button size="sm" variant="secondary" disabled>
                    Change
                  </Button>
                </SettingsControl>
              }
            />
          </SettingsSkeletonCard>
        ) : (
          <SettingsCard label="Profile">
            <SettingsRow title="Profile picture" note="PNG, JPEG or GIF, under 10 MB">
              <SettingsControl>
                <span className="ui-sp-avatar">
                  {draft.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a local object URL, like upstream
                    <img src={draft.avatar} alt="" />
                  ) : (
                    <span aria-hidden="true">{initials(draft.firstName, draft.lastName) || "?"}</span>
                  )}
                  {draft.avatar && (
                    <button
                      type="button"
                      className="ui-sp-avatar__remove"
                      aria-label="Remove picture"
                      onClick={() => {
                        setAvatarUrl(null);
                        setAndSave("avatar", undefined);
                        setTimeout(() => uploadRef.current?.focus());
                      }}
                    >
                      <Icon icon={Cancel01Icon} size={10} />
                    </button>
                  )}
                </span>
                <Button
                  ref={uploadRef}
                  size="sm"
                  variant="secondary"
                  icon={<Icon icon={Upload04Icon} size={15} />}
                  onClick={() => fileRef.current?.click()}
                >
                  {draft.avatar ? "Replace" : "Upload"}
                </Button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif" hidden onChange={pickAvatar} />
              </SettingsControl>
            </SettingsRow>
            <SettingsRow as="label" title="First name">
              <TextField
                className="ui-sp-field"
                value={draft.firstName}
                autoComplete="given-name"
                onChange={(e) => set("firstName", e.target.value)}
                onBlur={() => save()}
              />
            </SettingsRow>
            <SettingsRow as="label" title="Last name">
              <TextField
                className="ui-sp-field"
                value={draft.lastName}
                autoComplete="family-name"
                onChange={(e) => set("lastName", e.target.value)}
                onBlur={() => save()}
              />
            </SettingsRow>
            <SettingsRow title="Role" note="Helps tailor suggestions to your work">
              <SettingsSelect
                label="Role"
                value={draft.role}
                placeholder="Choose your role"
                options={profileRoles}
                icon={(role) => roleIcons[role]}
                onChange={(role) => setAndSave("role", role)}
              />
            </SettingsRow>
            <SettingsRow title="Email">
              <SettingsControl>
                <TextField className="ui-sp-field ui-sp-field--quiet" value={draft.email} readOnly aria-label="Email" title={draft.email} />
                <Button size="sm" variant="secondary" onClick={() => showToast(`We sent a link to change it to ${draft.email}`)}>
                  Change
                </Button>
              </SettingsControl>
            </SettingsRow>
          </SettingsCard>
        )}
        <SettingsHead title="Time preferences">Used for reminders, schedules and reports.</SettingsHead>
        {loading ? (
          <SettingsSkeletonCard label="Loading time preferences">
            <SettingsSkeletonRow title="Timezone" control={<SettingsSkeletonControl className="ui-sp-field" />} />
            <SettingsSkeletonRow title="Start week on" control={<SettingsSkeletonControl className="ui-sp-field" />} />
          </SettingsSkeletonCard>
        ) : (
          <SettingsCard label="Time preferences">
            <SettingsRow title="Timezone">
              <SettingsSelect
                label="Timezone"
                value={draft.timezone}
                options={profileTimezones}
                icon={() => Globe02Icon}
                onChange={(timezone) => setAndSave("timezone", timezone)}
              />
            </SettingsRow>
            <SettingsRow title="Start week on">
              <SettingsSelect
                label="Start week on"
                value={draft.weekStart}
                options={profileWeekStarts}
                icon={() => Calendar03Icon}
                onChange={(weekStart) => setAndSave("weekStart", weekStart)}
              />
            </SettingsRow>
          </SettingsCard>
        )}
        <SettingsHead title="Personal context">Describe what you do and how you work, so the assistant can adapt to you.</SettingsHead>
        {loading ? (
          <SettingsSkeletonArea label="Loading personal context" lines={["88%", "64%"]}>
            <TextArea
              className="ui-sp-context"
              minRows={4}
              maxRows={12}
              maxLength={CONTEXT_MAX}
              counter
              defaultValue=""
              aria-label="Personal context"
            />
          </SettingsSkeletonArea>
        ) : (
          <TextArea
            className="ui-sp-context"
            minRows={4}
            maxRows={12}
            maxLength={CONTEXT_MAX}
            counter
            value={draft.context}
            placeholder="E.g. I lead product at a small team, prefer short answers and write in British English."
            aria-label="Personal context"
            onChange={(e) => set("context", e.target.value)}
            onBlur={() => save(draft, "Context saved")}
          />
        )}
        {loading ? (
          <SettingsSkeletonCard label="Loading password" className="ui-sp-card ui-sp-card--alone">
            <SettingsSkeletonRow
              title="Password"
              note={<SettingsSkeletonLine width={220} bar={8} />}
              control={<SettingsSkeletonControl kind="button" width={108} />}
            />
          </SettingsSkeletonCard>
        ) : (
          <SettingsCard label="Password" alone>
            <SettingsRow
              title="Password"
              note={draft.hasPassword ? "Last changed 3 months ago" : "You sign in with a link sent to your email"}
            >
              <Button
                size="sm"
                variant="secondary"
                onClick={() => showToast(`Check ${draft.email} to ${draft.hasPassword ? "change" : "set"} your password`)}
              >
                {draft.hasPassword ? "Change password" : "Add password"}
              </Button>
            </SettingsRow>
          </SettingsCard>
        )}
      </div>
      {toast}
    </SettingsShell>
  );
}
