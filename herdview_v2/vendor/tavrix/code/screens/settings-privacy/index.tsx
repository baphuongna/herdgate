/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

/* Upstream injects the Settings General and Settings Security styles before its own (ui-sg-* rows, ui-ss-* tiles) */
import "../settings-general/index.css";
import "../settings-security/index.css";
import "./index.css";

import { useState, type ReactNode } from "react";
import { Button } from "../../components/button";
import { SegmentedControl } from "../../components/segmented-control";
import { Switch } from "../../components/switch";
import { ChatsIcon, ComputerIcon, EmptyState, Icon, Skeleton, useToast, type HugeIcon } from "../app-shell";
import {
  ArrowUpRight01Icon,
  SidebarLeftIcon_r as Cancel01Icon,
  Copy01Icon,
  Delete02Icon,
  Download04Icon,
  Link01Icon,
  Share08Icon,
  Tick02Icon,
  ViewIcon,
} from "../app-shell/icons";
import { SmartPhone01Icon } from "../settings-notifications/icons";
import {
  SettingsShell,
  SettingsSkeletonCard,
  SettingsSkeletonControl,
  SettingsSkeletonLine,
  SettingsSkeletonRow,
  SettingsSkeletonSwitch,
  type SettingsShellProps,
} from "../settings-general/settings-layout";
import { focusAfterRemove, useReturnFocus } from "../settings-security/focus";
import { Logout03Icon } from "../settings-security/icons";
import { LaptopIcon } from "./icons";

/*
 * Settings Privacy – what you share and where you're signed in, in the settings shell: ad measurement, product
 * analytics and model training switches, per-browser cookies (an inline panel), product update emails, active
 * sessions (sign out one or all others), chats shared by link (in the workspace / public, copy or stop sharing) and
 * a danger zone (export my data, delete all chats with an inline confirmation). Every change is saved at once and
 * confirmed with a toast. `empty` keeps only this device's session and no shared chats.
 */

export type PrivacyDevice = "laptop" | "phone" | "desktop";

export type PrivacySession = {
  id: string;
  device: PrivacyDevice;
  name: string;
  /** Joined with " · " under the name */
  meta: string[];
  /** This browser – can't be signed out here */
  current?: boolean;
};

export type PrivacySharedChat = {
  id: string;
  title: string;
  scope: "workspace" | "public";
  /** e.g. "Shared 2 days ago" */
  shared: string;
  views: number;
};

export type SettingsPrivacy = {
  adMeasurement: boolean;
  analytics: boolean;
  /** Anonymised chats may help train models */
  training: boolean;
  /** Optional cookies on this browser (necessary ones are always on) */
  cookies: { preferences: boolean; analytics: boolean };
  /** Subscribed to product update emails */
  updates: boolean;
  sessions: PrivacySession[];
  shared: PrivacySharedChat[];
};

export type SettingsPrivacyScreenProps = Omit<SettingsShellProps, "active" | "children"> & {
  /** Initial values (default: analytics on, three sessions, three shared chats) */
  privacy?: SettingsPrivacy;
  /** Called with all settings after every change */
  onSave?: (privacy: SettingsPrivacy) => void;
  /** "Export my data" was requested */
  onExport?: () => void;
  /** "Delete all chats" was confirmed */
  onDeleteChats?: () => void;
  /** Skeleton cards in place of the data */
  loading?: boolean;
  /** Only this device's session and no shared chats */
  empty?: boolean;
};

export const defaultPrivacy: SettingsPrivacy = {
  adMeasurement: false,
  analytics: true,
  training: false,
  cookies: { preferences: true, analytics: false },
  updates: false,
  sessions: [
    {
      id: "s1",
      device: "laptop",
      name: "Chrome on macOS",
      meta: ["Vienna, Austria", "Signed in with Google", "82.214.130.34"],
      current: true,
    },
    { id: "s2", device: "phone", name: "Safari on iPhone", meta: ["Vienna, Austria", "Active 3 hours ago"] },
    { id: "s3", device: "desktop", name: "Desktop app on Windows", meta: ["Berlin, Germany", "Active 6 days ago"] },
  ],
  shared: [
    { id: "c1", title: "Q4 pricing review with Finance", scope: "workspace", shared: "Shared 2 days ago", views: 14 },
    { id: "c2", title: "Onboarding checklist for new hires", scope: "workspace", shared: "Shared last week", views: 31 },
    { id: "c3", title: "How we write release notes", scope: "public", shared: "Shared 3 weeks ago", views: 208 },
  ],
};

const deviceIcons: Record<PrivacyDevice, HugeIcon> = {
  laptop: LaptopIcon,
  phone: SmartPhone01Icon,
  desktop: ComputerIcon,
};
const chatsIcon = ChatsIcon;

const shareUrl = (id: string) => `https://app.workspace.ai/share/${id}`;
const viewCount = new Intl.NumberFormat("en-US");

/* Loading sessions: [title width, note width, has a sign-out button] */
const skeletonSessions: [number, number, boolean][] = [
  [116, 288, false],
  [108, 172, true],
  [160, 168, true],
];
/* Loading shared chats: [title width, note width] */
const skeletonChats: [number, number][] = [
  [200, 168],
  [232, 172],
];

type ShareScope = PrivacySharedChat["scope"];

export function SettingsPrivacyScreen({
  privacy = defaultPrivacy,
  onSave,
  onExport,
  onDeleteChats,
  loading,
  empty,
  ...shellProps
}: SettingsPrivacyScreenProps) {
  const start = (isEmpty?: boolean): SettingsPrivacy =>
    isEmpty ? { ...privacy, sessions: privacy.sessions.filter((s) => s.current), shared: [] } : privacy;
  const [draft, setDraft] = useState(() => start(empty));
  /* Switching `empty` resets the data, like upstream's Data menu */
  const [wasEmpty, setWasEmpty] = useState(empty);
  if (wasEmpty !== empty) {
    setWasEmpty(empty);
    setDraft(start(empty));
  }
  const [toast, showToast] = useToast();
  const [cookiesOpen, setCookiesOpen] = useState(false);
  const [scope, setScope] = useState<ShareScope>("workspace");
  const [copied, setCopied] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [exported, setExported] = useState(false);
  const deleteRef = useReturnFocus(confirming && "delete");

  const save = (patch: Partial<SettingsPrivacy>, message: string) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    onSave?.(next);
    showToast(message);
  };
  const others = draft.sessions.filter((s) => !s.current);
  const visibleChats = draft.shared.filter((c) => c.scope === scope);
  const countIn = (s: ShareScope) => (loading ? undefined : draft.shared.filter((c) => c.scope === s).length);

  /* Upstream shows "Copied" even when the clipboard refuses the write; here it only flips once the link is copied */
  const copyLink = async (chat: PrivacySharedChat) => {
    try {
      if (!navigator.clipboard) return;
      await navigator.clipboard.writeText(shareUrl(chat.id));
    } catch {
      return;
    }
    setCopied(chat.id);
    setTimeout(() => setCopied((id) => (id === chat.id ? null : id)), 1600);
  };

  const policyNote = (link: ReactNode) => (
    <>
      Shares a hashed email and sign-up events with ad partners, so we can tell which ads work. {link}
    </>
  );

  return (
    <SettingsShell active="Privacy" {...shellProps}>
      <div className="ui-as-page ui-sg ui-ss ui-spv">
        <h1 className="ui-as-page-title">Privacy</h1>
        <p className="ui-as-page-sub">Decide what you share and where you&apos;re signed in.</p>

        <header className="ui-sg-head">
          <h2>Data and cookies</h2>
          <p>Changes apply on all your devices. Your chats and files are never shared with ad partners.</p>
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading data and cookies" className="ui-sg-card">
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Ad measurement"
              note={policyNote(
                <span className="ui-spv-link">
                  Privacy policy
                  <Icon icon={ArrowUpRight01Icon} size={11} />
                </span>,
              )}
              control={<SettingsSkeletonSwitch />}
            />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Product analytics"
              note="Counts which features you use – never what you type. Works without cookies."
              control={<SettingsSkeletonSwitch />}
            />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Improve models with my chats"
              note="Lets anonymised chats help train future models. Off by default; workspace chats are never used."
              control={<SettingsSkeletonSwitch />}
            />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Cookies on this browser"
              note="Choose which cookies this device may keep"
              control={
                <Button size="sm" variant="secondary" disabled>
                  Manage cookies
                </Button>
              }
            />
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Data and cookies">
            <SwitchRow
              title="Ad measurement"
              note={policyNote(
                <a href="#privacy-policy" className="ui-spv-link">
                  Privacy policy
                  <Icon icon={ArrowUpRight01Icon} size={11} />
                </a>,
              )}
              on={draft.adMeasurement}
              onChange={(on) => save({ adMeasurement: on }, on ? "Ad measurement on" : "Ad measurement off")}
            />
            <SwitchRow
              title="Product analytics"
              note="Counts which features you use – never what you type. Works without cookies."
              on={draft.analytics}
              onChange={(on) => save({ analytics: on }, on ? "Product analytics on" : "Product analytics off")}
            />
            <SwitchRow
              title="Improve models with my chats"
              note="Lets anonymised chats help train future models. Off by default; workspace chats are never used."
              on={draft.training}
              onChange={(on) =>
                save({ training: on }, on ? "Your chats can help train models" : "Your chats stay out of training")
              }
            />
            <div className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Cookies on this browser</b>
                <small>Choose which cookies this device may keep</small>
              </span>
              <Button size="sm" variant="secondary" aria-expanded={cookiesOpen} onClick={() => setCookiesOpen((o) => !o)}>
                {cookiesOpen ? "Done" : "Manage cookies"}
              </Button>
            </div>
            {cookiesOpen && (
              <div className="ui-spv-cookies ui-ss-rise">
                <CookieRow title="Necessary" note="Keep you signed in and secure" on locked />
                <CookieRow
                  title="Preferences"
                  note="Remember the theme, language and sidebar"
                  on={draft.cookies.preferences}
                  onChange={(on) =>
                    save(
                      { cookies: { ...draft.cookies, preferences: on } },
                      on ? "Preference cookies allowed" : "Preference cookies blocked",
                    )
                  }
                />
                <CookieRow
                  title="Analytics"
                  note="Measure page loads and errors on this browser"
                  on={draft.cookies.analytics}
                  onChange={(on) =>
                    save(
                      { cookies: { ...draft.cookies, analytics: on } },
                      on ? "Analytics cookies allowed" : "Analytics cookies blocked",
                    )
                  }
                />
              </div>
            )}
          </section>
        )}

        <header className="ui-sg-head">
          <h2>Emails</h2>
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading emails" className="ui-sg-card">
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Product updates"
              note={<SettingsSkeletonLine width={380} bar={8} />}
              control={<SettingsSkeletonControl kind="button" width={76} />}
            />
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Emails">
            <div className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Product updates</b>
                <small>
                  {draft.updates
                    ? "About one email a month with new features and tips. Unsubscribe any time."
                    : "Occasional emails about new features and tips – never more than one a month."}
                </small>
              </span>
              {draft.updates ? (
                <span className="ui-sg-control">
                  <span className="ui-ss-badge" data-tone="ok">
                    Subscribed
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => save({ updates: false }, "Unsubscribed")}>
                    Unsubscribe
                  </Button>
                </span>
              ) : (
                <Button size="sm" onClick={() => save({ updates: true }, "Subscribed to product updates")}>
                  Subscribe
                </Button>
              )}
            </div>
          </section>
        )}

        <header className="ui-sg-head ui-ss-head">
          <span>
            <h2>Active sessions</h2>
            <p>Devices signed in to your account. Sign out any you don&apos;t recognise.</p>
          </span>
          {others.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              icon={<Icon icon={Logout03Icon} size={15} />}
              disabled={loading}
              onClick={(e) => {
                focusAfterRemove(
                  e.currentTarget
                    .closest(".ui-ss-head")
                    ?.nextElementSibling?.querySelector<HTMLElement>(".ui-spv-signout"),
                  ".ui-spv-signout",
                );
                save({ sessions: draft.sessions.filter((s) => s.current) }, "Signed out everywhere else");
              }}
            >
              Sign out others
            </Button>
          )}
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading sessions" className="ui-sg-card">
            {skeletonSessions.map(([title, note, button], i) => (
              <SettingsSkeletonRow
                key={i}
                row="ui-sg-row"
                className="ui-spv-session"
                control={button && <SettingsSkeletonControl kind="button" width={64} />}
              >
                <span className="ui-ss-domain__name">
                  <Skeleton width={32} height={32} radius={9} />
                  <span className="ui-sg-label">
                    <b>
                      <SettingsSkeletonLine width={title} />
                    </b>
                    <small>
                      <SettingsSkeletonLine width={note} bar={8} />
                    </small>
                  </span>
                </span>
              </SettingsSkeletonRow>
            ))}
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Active sessions">
            {draft.sessions.map((session) => (
              <div key={session.id} className="ui-sg-row ui-spv-session">
                <span className="ui-ss-domain__name">
                  <span className="ui-ss-tile ui-spv-tile" aria-hidden="true">
                    <Icon icon={deviceIcons[session.device]} size={16} />
                  </span>
                  <span className="ui-sg-label">
                    <b>
                      {session.name}
                      {session.current && (
                        <span className="ui-ss-badge" data-tone="ok">
                          This device
                        </span>
                      )}
                    </b>
                    <small>{session.meta.join(" · ")}</small>
                  </span>
                </span>
                {!session.current && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="ui-spv-signout"
                    aria-label={`Sign out ${session.name}`}
                    onClick={(e) => {
                      focusAfterRemove(e.currentTarget, ".ui-spv-signout");
                      save(
                        { sessions: draft.sessions.filter((s) => s.id !== session.id) },
                        `${session.name} signed out`,
                      );
                    }}
                  >
                    Sign out
                  </Button>
                )}
              </div>
            ))}
          </section>
        )}

        <header className="ui-sg-head">
          <h2>Shared chats</h2>
          <p>Every chat you&apos;ve shared by link. Stopping a share breaks the link at once.</p>
        </header>
        <SegmentedControl<ShareScope>
          className="ui-spv-tabs"
          size="sm"
          variant="tray"
          kind="tabs"
          aria-label="Shared with"
          value={scope}
          onChange={setScope}
          options={[
            { value: "workspace", label: "In the workspace", count: countIn("workspace") },
            { value: "public", label: "Public links", count: countIn("public") },
          ]}
        />
        {loading ? (
          <SettingsSkeletonCard label="Loading shared chats" className="ui-sg-card">
            {skeletonChats.map(([title, note], i) => (
              <SettingsSkeletonRow
                key={i}
                row="ui-sg-row"
                className="ui-ss-domain ui-spv-chat"
                control={<SettingsSkeletonControl kind="button" width={92} />}
              >
                <span className="ui-ss-domain__name">
                  <Skeleton width={28} height={28} radius={8} />
                  <span className="ui-sg-label">
                    <b>
                      <SettingsSkeletonLine width={title} />
                    </b>
                    <small>
                      <SettingsSkeletonLine width={note} bar={8} />
                    </small>
                  </span>
                </span>
              </SettingsSkeletonRow>
            ))}
          </SettingsSkeletonCard>
        ) : visibleChats.length === 0 ? (
          <EmptyState
            icon={scope === "public" ? Link01Icon : Share08Icon}
            title={scope === "public" ? "No public links" : "No shared chats"}
            text={
              scope === "public"
                ? "Nothing you've written is open to the web."
                : "Chats you share with the workspace show up here."
            }
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={<Icon icon={chatsIcon} size={15} />}
                onClick={() => shellProps.onNavigate?.("Back to app")}
              >
                Open chats
              </Button>
            }
          />
        ) : (
          <section className="ui-sg-card" aria-label="Shared chats">
            {visibleChats.map((chat) => (
              <div key={chat.id} className="ui-sg-row ui-ss-domain ui-spv-chat">
                <span className="ui-ss-domain__name">
                  <span className="ui-ss-tile" aria-hidden="true">
                    <Icon icon={chatsIcon} size={15} />
                  </span>
                  <span className="ui-sg-label">
                    <b title={chat.title}>{chat.title}</b>
                    <small>
                      <span>{chat.shared}</span>
                      <span aria-hidden="true">·</span>
                      <span className="ui-spv-views">
                        <Icon icon={ViewIcon} size={12} />
                        {viewCount.format(chat.views)} {chat.views === 1 ? "view" : "views"}
                      </span>
                    </small>
                  </span>
                </span>
                <span className="ui-sg-control">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="ui-spv-copy"
                    aria-label={`Copy link to ${chat.title}`}
                    icon={<Icon icon={copied === chat.id ? Tick02Icon : Copy01Icon} size={15} />}
                    onClick={() => void copyLink(chat)}
                  >
                    {copied === chat.id ? "Copied" : "Copy link"}
                  </Button>
                  <button
                    type="button"
                    className="ui-as-icon-btn ui-ss-remove"
                    aria-label={`Stop sharing ${chat.title}`}
                    onClick={(e) => {
                      focusAfterRemove(e.currentTarget);
                      save({ shared: draft.shared.filter((c) => c.id !== chat.id) }, `Stopped sharing “${chat.title}”`);
                    }}
                  >
                    <Icon icon={Cancel01Icon} size={14} />
                  </button>
                </span>
              </div>
            ))}
          </section>
        )}

        <header className="ui-sg-head">
          <h2>Danger zone</h2>
        </header>
        <section className="ui-sg-card" aria-label="Danger zone">
          <div className="ui-sg-row">
            <span className="ui-sg-label">
              <b>Export my data</b>
              <small>
                {exported
                  ? "We're putting it together – the link arrives by email within an hour"
                  : "Every chat and file you own, as a ZIP of Markdown and JSON"}
              </small>
            </span>
            <Button
              size="sm"
              variant="secondary"
              icon={<Icon icon={exported ? Tick02Icon : Download04Icon} size={15} />}
              disabled={exported || loading}
              onClick={() => {
                onExport?.();
                setExported(true);
                showToast("Export started – check your email");
              }}
            >
              {exported ? "Requested" : "Export"}
            </Button>
          </div>
          <div className="ui-sg-row">
            <span className="ui-sg-label">
              <b>Delete all chats</b>
              <small>Removes every chat you started, shared ones included. Files and agents stay.</small>
            </span>
            {confirming ? (
              <span className="ui-sg-control ui-ss-rise" onKeyDown={(e) => e.key === "Escape" && setConfirming(false)}>
                <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
                <button
                  type="button"
                  className="ui-sg-danger ui-sg-danger--solid"
                  autoFocus
                  onClick={() => {
                    onDeleteChats?.();
                    setConfirming(false);
                    save({ shared: [] }, "All chats deleted");
                  }}
                >
                  Delete for good
                </button>
              </span>
            ) : (
              <button
                ref={deleteRef("delete")}
                type="button"
                className="ui-sg-danger"
                disabled={loading}
                onClick={() => setConfirming(true)}
              >
                <Icon icon={Delete02Icon} size={15} />
                Delete all chats
              </button>
            )}
          </div>
        </section>
      </div>
      {toast}
    </SettingsShell>
  );
}

/** A row with a switch on the right, named by its title */
function SwitchRow({
  title,
  note,
  on,
  onChange,
}: {
  title: string;
  note: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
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

/** A cookie kind inside the "Manage cookies" panel: a switch, or "Always on" when it can't be turned off */
function CookieRow({
  title,
  note,
  on,
  locked,
  onChange,
}: {
  title: string;
  note: string;
  on: boolean;
  locked?: boolean;
  onChange?: (on: boolean) => void;
}) {
  return (
    <div className="ui-spv-cookie">
      <span className="ui-sg-label">
        <b>{title}</b>
        <small>{note}</small>
      </span>
      {locked ? (
        <span className="ui-spv-always">Always on</span>
      ) : (
        <Switch aria-label={`${title} cookies`} checked={on} onChange={(e) => onChange?.(e.target.checked)} />
      )}
    </div>
  );
}
