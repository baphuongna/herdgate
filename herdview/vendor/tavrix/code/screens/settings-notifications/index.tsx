/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

/* Upstream injects the Settings General and Settings Security styles before its own (ui-sg-* rows, ui-ss-rise) */
import "../settings-general/index.css";
import "../settings-security/index.css";
import "./index.css";

import { useState } from "react";
import { Select } from "../../components/select";
import { Switch } from "../../components/switch";
import { Icon, Moon02Icon, ShellMenu, Sun03Icon, useToast, type HugeIcon } from "../app-shell";
import { ArrowDown01Icon } from "../app-shell/icons";
import { Mail01Icon } from "../kanban/icons";
import {
  Notification01Icon,
  SettingsShell,
  SettingsSkeletonCard,
  SettingsSkeletonControl,
  SettingsSkeletonLine,
  SettingsSkeletonRow,
  SettingsSkeletonSwitch,
  type SettingsShellProps,
} from "../settings-general/settings-layout";
import { InboxIcon, SmartPhone01Icon } from "./icons";

/*
 * Settings Notifications – what you hear about and where, in the settings shell: the daily digest (with its send
 * time) and the weekly usage report, a channel per notification type (plus "Notify on" for all of them at once) and
 * quiet hours for mobile pushes. Every change is saved at once and confirmed with a toast.
 */

export type NotificationChannel = "both" | "email" | "mobile" | "inbox";

export type NotificationType = {
  id: string;
  title: string;
  note: string;
  channel: NotificationChannel;
};

export type SettingsNotifications = {
  /** One email a day instead of many */
  digest: boolean;
  /** "HH:MM", one of notificationMorningTimes */
  digestTime: string;
  weeklyReport: boolean;
  types: NotificationType[];
  /** Hold mobile pushes at night */
  quiet: boolean;
  /** "HH:MM", one of notificationEveningTimes */
  quietFrom: string;
  /** "HH:MM", one of notificationMorningTimes */
  quietTo: string;
};

export type SettingsNotificationsScreenProps = Omit<SettingsShellProps, "active" | "children"> & {
  /** Initial values (default: digest at 08:00, eight notification types, quiet hours off) */
  notifications?: SettingsNotifications;
  /** Called with all settings after every change */
  onSave?: (notifications: SettingsNotifications) => void;
  /** Skeleton cards in place of the data */
  loading?: boolean;
};

export const defaultNotifications: SettingsNotifications = {
  digest: true,
  digestTime: "08:00",
  weeklyReport: false,
  types: [
    { id: "mentions", title: "Mentions", note: "Someone mentions you in a chat or a file", channel: "both" },
    { id: "replies", title: "Replies", note: "Answers to your comments", channel: "both" },
    { id: "approvals", title: "Approvals", note: "An agent waits for your OK before it acts", channel: "both" },
    { id: "runs", title: "Finished runs", note: "An agent you started is done", channel: "mobile" },
    { id: "failures", title: "Failed runs", note: "A run stopped with an error or ran out of budget", channel: "both" },
    { id: "shared", title: "Shared with you", note: "Chats, folders and agents others share", channel: "email" },
    { id: "invites", title: "Access requests", note: "People asking to join a folder or agent you own", channel: "email" },
    { id: "usage", title: "Usage limits", note: "Your plan reaches 80% and 100% of its credits", channel: "email" },
  ],
  quiet: false,
  quietFrom: "22:00",
  quietTo: "08:00",
};

export const notificationChannels: { id: NotificationChannel; label: string; icon: HugeIcon }[] = [
  { id: "both", label: "Email and mobile", icon: Notification01Icon },
  { id: "email", label: "Email", icon: Mail01Icon },
  { id: "mobile", label: "Mobile", icon: SmartPhone01Icon },
  { id: "inbox", label: "Inbox only", icon: InboxIcon },
];

export const notificationMorningTimes = ["06:00", "07:00", "08:00", "09:00", "10:00"];
export const notificationEveningTimes = ["20:00", "21:00", "22:00", "23:00", "00:00"];

/* Widths of the gray title and note bars in the loading notification types */
const skeletonTitleWidths = [72, 56, 76, 92, 80, 108, 104, 88];
const skeletonNoteWidths = [232, 152, 248, 160, 264, 216, 256, 240];

const sunIcon = Sun03Icon;
const moonIcon = Moon02Icon;

export function SettingsNotificationsScreen({
  notifications = defaultNotifications,
  onSave,
  loading,
  ...shellProps
}: SettingsNotificationsScreenProps) {
  const [draft, setDraft] = useState(notifications);
  const [toast, showToast] = useToast();

  const save = (patch: Partial<SettingsNotifications>, message: string) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    onSave?.(next);
    showToast(message);
  };
  const setChannel = (id: string, channel: NotificationChannel) => {
    const type = draft.types.find((t) => t.id === id);
    if (!type || type.channel === channel) return;
    save(
      { types: draft.types.map((t) => (t.id === id ? { ...t, channel } : t)) },
      `${type.title}: ${notificationChannels.find((c) => c.id === channel)?.label.toLowerCase()}`,
    );
  };
  /* The channel every type shares – checked in the "Notify on" menu; none when they differ */
  const common = draft.types.every((t) => t.channel === draft.types[0]?.channel) ? draft.types[0]?.channel : undefined;

  return (
    <SettingsShell active="Notifications" {...shellProps}>
      <div className="ui-as-page ui-sg ui-ss ui-sn">
        <h1 className="ui-as-page-title">Notifications</h1>
        <p className="ui-as-page-sub">Choose what you hear about and where. Everything still lands in your inbox.</p>

        <header className="ui-sg-head">
          <h2>Digest</h2>
          <p>One email instead of many – what happened while you were away.</p>
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading digest" className="ui-sg-card">
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Daily digest"
              note="Approvals waiting, runs that finished or failed, and mentions"
              control={<SettingsSkeletonSwitch />}
            />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Send at"
              note="In your time zone, Europe/Vienna"
              control={<SettingsSkeletonControl className="ui-sn-time" />}
            />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Weekly usage report"
              note="Credits spent, the busiest agents and the models used, every Monday"
              control={<SettingsSkeletonSwitch />}
            />
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Digest">
            <SwitchRow
              title="Daily digest"
              note="Approvals waiting, runs that finished or failed, and mentions"
              on={draft.digest}
              onChange={(on) => save({ digest: on }, on ? "Daily digest on" : "Daily digest off")}
            />
            {draft.digest && (
              <div className="ui-sg-row ui-ss-rise">
                <span className="ui-sg-label">
                  <b>Send at</b>
                  <small>In your time zone, Europe/Vienna</small>
                </span>
                <TimeSelect
                  label="Digest time"
                  value={draft.digestTime}
                  icon={sunIcon}
                  options={notificationMorningTimes}
                  onChange={(time) => save({ digestTime: time }, `Digest at ${time}`)}
                />
              </div>
            )}
            <SwitchRow
              title="Weekly usage report"
              note="Credits spent, the busiest agents and the models used, every Monday"
              on={draft.weeklyReport}
              onChange={(on) => save({ weeklyReport: on }, on ? "Weekly report on" : "Weekly report off")}
            />
          </section>
        )}

        <header className="ui-sg-head">
          <h2>Notification types</h2>
          <p>Choose where each one is delivered.</p>
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading notification types" className="ui-sg-card">
            <div className="ui-sn-thead" data-skel="">
              <span className="ui-sn-thead__label">Notify me about</span>
              <button type="button" className="ui-sn-all" disabled>
                Notify on
                <Icon icon={ArrowDown01Icon} size={13} />
              </button>
            </div>
            {skeletonTitleWidths.map((width, i) => (
              <SettingsSkeletonRow
                key={i}
                row="ui-sg-row"
                className="ui-sn-type"
                title={<SettingsSkeletonLine width={width} />}
                note={<SettingsSkeletonLine width={skeletonNoteWidths[i]} bar={8} />}
                control={<SettingsSkeletonControl className="ui-sn-select" />}
              />
            ))}
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Notification types">
            <div className="ui-sn-thead">
              <span className="ui-sn-thead__label">Notify me about</span>
              <ShellMenu
                align="end"
                items={notificationChannels.map((channel) => ({
                  label: channel.label,
                  icon: channel.icon,
                  checked: channel.id === common,
                  onSelect: () =>
                    save(
                      { types: draft.types.map((t) => ({ ...t, channel: channel.id })) },
                      `Everything: ${channel.label.toLowerCase()}`,
                    ),
                }))}
                trigger={({ open, toggle }) => (
                  <button
                    type="button"
                    className="ui-sn-all"
                    aria-label="Notify on – for every type"
                    aria-expanded={open}
                    onClick={toggle}
                  >
                    Notify on
                    <Icon icon={ArrowDown01Icon} size={13} />
                  </button>
                )}
              />
            </div>
            {draft.types.map((type) => (
              <div key={type.id} className="ui-sg-row ui-sn-type">
                <span className="ui-sg-label">
                  <b>{type.title}</b>
                  <small>{type.note}</small>
                </span>
                <Select
                  className="ui-sn-select"
                  aria-label={`Where to send ${type.title}`}
                  value={type.channel}
                  options={notificationChannels.map((channel) => ({
                    value: channel.id,
                    label: channel.label,
                    icon: <Icon icon={channel.icon} size={16} />,
                  }))}
                  onChange={(channel) => setChannel(type.id, channel as NotificationChannel)}
                />
              </div>
            ))}
          </section>
        )}

        <header className="ui-sg-head">
          <h2>Quiet hours</h2>
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading quiet hours" className="ui-sg-card">
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Hold pushes at night"
              note={<SettingsSkeletonLine width={296} bar={8} />}
              control={<SettingsSkeletonSwitch />}
            />
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Quiet hours">
            <SwitchRow
              title="Hold pushes at night"
              note={
                draft.quiet
                  ? `No pushes from ${draft.quietFrom} to ${draft.quietTo} – approvals and failed runs still get through`
                  : "Mobile pushes wait until morning; emails are sent as usual"
              }
              on={draft.quiet}
              onChange={(on) => save({ quiet: on }, on ? "Quiet hours on" : "Quiet hours off")}
            />
            {draft.quiet && (
              <div className="ui-sg-row ui-ss-rise">
                <span className="ui-sg-label">
                  <b>From – to</b>
                  <small>Every day, in your time zone</small>
                </span>
                <span className="ui-sg-control">
                  <TimeSelect
                    label="Quiet from"
                    value={draft.quietFrom}
                    icon={moonIcon}
                    options={notificationEveningTimes}
                    onChange={(time) => save({ quietFrom: time }, `Quiet from ${time}`)}
                  />
                  <span className="ui-sn-dash" aria-hidden="true">
                    –
                  </span>
                  <TimeSelect
                    label="Quiet until"
                    value={draft.quietTo}
                    icon={sunIcon}
                    options={notificationMorningTimes}
                    onChange={(time) => save({ quietTo: time }, `Quiet until ${time}`)}
                  />
                </span>
              </div>
            )}
          </section>
        )}
      </div>
      {toast}
    </SettingsShell>
  );
}

/** A row with a switch on the right, named by its title */
function SwitchRow({ title, note, on, onChange }: { title: string; note: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="ui-sg-row">
      <span className="ui-sg-label">
        <b>{title}</b>
        <small>{note}</small>
      </span>
      <Switch aria-label={title} checked={on} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

/** A 112px select of times, each with the same icon */
function TimeSelect({
  label,
  value,
  icon,
  options,
  onChange,
}: {
  label: string;
  value: string;
  icon: HugeIcon;
  options: string[];
  onChange: (time: string) => void;
}) {
  return (
    <Select
      className="ui-sn-time"
      aria-label={label}
      value={value}
      options={options.map((time) => ({ value: time, label: time, icon: <Icon icon={icon} size={16} /> }))}
      onChange={onChange}
    />
  );
}
