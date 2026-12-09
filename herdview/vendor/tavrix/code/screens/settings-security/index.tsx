/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "../settings-general/index.css";
import "./index.css";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "../../components/button";
import { Select } from "../../components/select";
import { Switch } from "../../components/switch";
import { TextField } from "../../components/text-field";
import { EmptyState, Icon, Loading, Skeleton, Spinner, useToast } from "../app-shell";
import {
  Clock01Icon,
  Copy01Icon,
  Globe02Icon,
  InformationCircleIcon,
  SidebarLeftIcon_r as Cancel01Icon,
  Tick02Icon,
} from "../app-shell/icons";
import {
  SettingsShell,
  SettingsSkeletonCard,
  SettingsSkeletonControl,
  SettingsSkeletonGhost,
  SettingsSkeletonLine,
  SettingsSkeletonRow,
  SettingsSkeletonSwitch,
  Shield01Icon,
  type SettingsShellProps,
} from "../settings-general/settings-layout";
import { focusAfterRemove, useReturnFocus } from "./focus";
import { Add01Icon, Logout03Icon } from "./icons";

/*
 * Settings Security – who can sign in to the workspace and how: email domains (add, verify through a DNS TXT
 * record, remove), joining by domain and required SSO (both need a verified domain), two-step verification,
 * session length, the identity provider's URLs (shown while SSO is on), an IP allowlist and "Sign out everyone"
 * with an inline confirmation. Every save shows a toast. `empty` starts with no domains and no ranges.
 */

export type SecurityDomain = { name: string; verified: boolean };

export type SettingsSecurity = {
  domains: SecurityDomain[];
  /** Anyone with a verified address joins as a member without an invite */
  joinByDomain: boolean;
  /** Members at a verified domain sign in through the identity provider */
  sso: boolean;
  /** The identity provider's metadata URL (shown while sso is on) */
  metadataUrl: string;
  twoStep: boolean;
  /** One of securitySessionLengths */
  session: string;
  /** CIDR ranges, e.g. 203.0.113.0/24; none lets every network in */
  ipRanges: string[];
};

export type SettingsSecurityScreenProps = Omit<SettingsShellProps, "active" | "children"> & {
  /** Initial values (default acme.com verified, acme.io pending, SSO on) */
  security?: SettingsSecurity;
  /** Called with the whole settings object after every change */
  onSave?: (security: SettingsSecurity) => void;
  /** Checks a domain's TXT record; resolve false when it isn't there yet (default: succeeds after 1.4 s) */
  onVerifyDomain?: (domain: string) => Promise<boolean>;
  /** Called once "Sign out now" is confirmed */
  onSignOutAll?: () => void;
  /** Skeleton cards in place of the data */
  loading?: boolean;
  /** Start without domains, ranges, joining or SSO */
  empty?: boolean;
};

export const securitySessionLengths = ["12 hours", "1 day", "7 days", "30 days", "90 days"] as const;

const defaultSecurity: SettingsSecurity = {
  domains: [
    { name: "acme.com", verified: true },
    { name: "acme.io", verified: false },
  ],
  joinByDomain: true,
  sso: true,
  metadataUrl: "https://acme.okta.com/app/exk4p2/sso/saml/metadata",
  twoStep: false,
  session: "30 days",
  ipRanges: [],
};
const AUDIENCE_URI = "https://app.workspace.ai/saml/acme";
const ACS_URL = "https://app.workspace.ai/saml/acme/acs";
const DOMAIN_RE = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const RANGE_RE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}\/(3[0-2]|[12]?\d)$/;
const fakeVerify = () => new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 1400));

/** Joining by domain and SSO need a verified domain: switch them off when none is left */
const withVerifiedRules = (s: SettingsSecurity): SettingsSecurity =>
  s.domains.some((d) => d.verified) || !(s.joinByDomain || s.sso) ? s : { ...s, joinByDomain: false, sso: false };

export type SkeletonEmptyProps = {
  /** Announced while loading */
  label: string;
  /** Widths of the title, text and button shapes */
  title?: number;
  text?: number;
  action?: number;
};

/** An empty state while loading: gray shapes in place of icon, title, text and button */
export function SkeletonEmpty({ label, title = 96, text = 280, action = 88 }: SkeletonEmptyProps) {
  return (
    <Loading label={label} className="ui-as-empty">
      <Skeleton width={42} height={42} radius={11} />
      <b className="ui-as-empty__title">
        <SettingsSkeletonLine width={title} />
      </b>
      <p className="ui-as-empty__text">
        <SettingsSkeletonLine width={text} />
      </p>
      <Skeleton className="ui-ss-skel-btn" width={action} height={24} radius={6} />
    </Loading>
  );
}

type Adding = "domain" | "range" | null;

export function SettingsSecurityScreen({
  security = defaultSecurity,
  onSave,
  onVerifyDomain = fakeVerify,
  onSignOutAll,
  loading,
  empty,
  ...shellProps
}: SettingsSecurityScreenProps) {
  const start = (isEmpty?: boolean): SettingsSecurity =>
    withVerifiedRules(
      isEmpty ? { ...security, domains: [], ipRanges: [], joinByDomain: false, sso: false, metadataUrl: "" } : security,
    );
  const [draft, setDraft] = useState(() => start(empty));
  /* Switching `empty` resets the data, like upstream's Data menu */
  const [wasEmpty, setWasEmpty] = useState(empty);
  if (wasEmpty !== empty) {
    setWasEmpty(empty);
    setDraft(start(empty));
  }
  const [toast, showToast] = useToast();
  const [checking, setChecking] = useState<string | null>(null);
  const [adding, setAdding] = useState<Adding>(null);
  const [entry, setEntry] = useState("");
  const [confirming, setConfirming] = useState(false);
  const savedMetadata = useRef(security.metadataUrl);
  const addRef = useReturnFocus(adding);
  const signOutRef = useReturnFocus(confirming && "signOut");
  const hasVerified = draft.domains.some((d) => d.verified);

  const update = (patch: Partial<SettingsSecurity>, message?: string) => {
    const next = withVerifiedRules({ ...draft, ...patch });
    setDraft(next);
    onSave?.(next);
    if (message) showToast(message);
  };
  const verify = async (domain: string) => {
    setChecking(domain);
    const ok = await onVerifyDomain(domain);
    setChecking(null);
    if (!ok) return showToast(`No TXT record found for ${domain} yet`);
    setDraft((d) => {
      const next = { ...d, domains: d.domains.map((x) => (x.name === domain ? { ...x, verified: true } : x)) };
      onSave?.(next);
      return next;
    });
    showToast(`${domain} verified`);
  };
  const openAdd = (kind: Exclude<Adding, null>) => {
    setEntry("");
    setAdding(kind);
  };
  const cancelAdd = () => {
    setAdding(null);
    setEntry("");
  };
  const submitAdd = (e: FormEvent) => {
    e.preventDefault();
    const value = entry
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/$/, adding === "range" ? "/" : "");
    if (adding === "domain") {
      if (!DOMAIN_RE.test(value)) return showToast("Enter a domain like acme.com");
      if (draft.domains.some((d) => d.name === value)) return showToast(`${value} is already on the list`);
      update({ domains: [...draft.domains, { name: value, verified: false }] }, `${value} added – verify it next`);
    } else {
      if (!RANGE_RE.test(value)) return showToast("Enter a range like 203.0.113.0/24");
      if (draft.ipRanges.includes(value)) return showToast(`${value} is already on the list`);
      update({ ipRanges: [...draft.ipRanges, value] }, "Range added");
    }
    cancelAdd();
  };
  /* Upstream says "Copied" even when the clipboard refuses the write; here only a successful write does */
  const copy = async (text: string) => {
    try {
      if (!navigator.clipboard) throw new Error("No clipboard");
      await navigator.clipboard.writeText(text);
    } catch {
      showToast("Couldn't copy – select the text and copy it");
      return false;
    }
    showToast("Copied");
    return true;
  };

  return (
    <SettingsShell active="Security" {...shellProps}>
      <div className="ui-as-page ui-sg ui-ss">
        <h1 className="ui-as-page-title">Security</h1>
        <p className="ui-as-page-sub">Decide who can sign in to your workspace and how.</p>
        <header className="ui-sg-head ui-ss-head">
          <span>
            <h2>Email domains</h2>
            <p>Verify the domains your team signs in with. Verified domains unlock joining by domain and single sign-on.</p>
          </span>
          {adding !== "domain" && (
            <Button
              ref={addRef("domain")}
              size="sm"
              variant="secondary"
              icon={<Icon icon={Add01Icon} size={15} />}
              disabled={loading}
              onClick={() => openAdd("domain")}
            >
              Add domain
            </Button>
          )}
        </header>
        {loading ? (
          <>
            <SettingsSkeletonCard label="Loading email domains" className="ui-sg-card">
              {[72, 64].map((width, i) => (
                <SettingsSkeletonRow key={i} row="ui-sg-row" className="ui-ss-domain">
                  <span className="ui-ss-domain__name">
                    <Skeleton width={28} height={28} radius={8} />
                    <b>
                      <SettingsSkeletonLine width={width} />
                    </b>
                    <Skeleton width={i ? 54 : 58} height={20} radius={999} />
                  </span>
                </SettingsSkeletonRow>
              ))}
              <p className="ui-ss-dns" data-skel="">
                <Icon icon={InformationCircleIcon} size={14} />
                <span>
                  Add a TXT record{" "}
                  <SettingsSkeletonGhost inline radius={5}>
                    <code>workspace-verify=000000</code>
                  </SettingsSkeletonGhost>{" "}
                  to the domain&apos;s DNS, then press Verify.
                </span>
              </p>
            </SettingsSkeletonCard>
            <SettingsSkeletonCard label="Loading joining" className="ui-sg-card">
              <SettingsSkeletonRow
                row="ui-sg-row"
                title="Join by domain"
                note={<SettingsSkeletonLine width={340} bar={8} />}
                control={<SettingsSkeletonSwitch />}
              />
            </SettingsSkeletonCard>
          </>
        ) : (
          <>
            {draft.domains.length === 0 && adding !== "domain" ? (
              <EmptyState
                icon={Globe02Icon}
                title="No domains yet"
                text="Add your company's domain to unlock joining by domain and SSO."
                action={
                  <Button variant="secondary" size="sm" icon={<Icon icon={Add01Icon} size={15} />} onClick={() => openAdd("domain")}>
                    Add domain
                  </Button>
                }
              />
            ) : (
              <section className="ui-sg-card" aria-label="Email domains">
                {draft.domains.map((domain) => (
                  <div key={domain.name} className="ui-sg-row ui-ss-domain">
                    <span className="ui-ss-domain__name">
                      <span className="ui-ss-tile" aria-hidden="true">
                        <Icon icon={Globe02Icon} size={15} />
                      </span>
                      <b title={domain.name}>{domain.name}</b>
                      <span className="ui-ss-badge" data-tone={domain.verified ? "ok" : undefined}>
                        {domain.verified ? "Verified" : checking === domain.name ? "Checking…" : "Pending"}
                      </span>
                    </span>
                    <span className="ui-sg-control">
                      {!domain.verified && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={checking === domain.name}
                          onClick={() => verify(domain.name)}
                        >
                          {checking === domain.name ? <Spinner size={12} label="Checking" /> : "Verify"}
                        </Button>
                      )}
                      <button
                        type="button"
                        className="ui-as-icon-btn ui-ss-remove"
                        aria-label={`Remove ${domain.name}`}
                        onClick={(e) => {
                          focusAfterRemove(e.currentTarget);
                          update({ domains: draft.domains.filter((d) => d.name !== domain.name) }, `${domain.name} removed`);
                        }}
                      >
                        <Icon icon={Cancel01Icon} size={14} />
                      </button>
                    </span>
                  </div>
                ))}
                {adding === "domain" && (
                  <AddRow label="Domain" placeholder="acme.com" value={entry} onChange={setEntry} onSubmit={submitAdd} onCancel={cancelAdd} />
                )}
                {draft.domains.some((d) => !d.verified) && (
                  <p className="ui-ss-dns">
                    <Icon icon={InformationCircleIcon} size={14} />
                    <span>
                      Add a TXT record <code>workspace-verify=7f3a9c</code> to the domain&apos;s DNS, then press Verify.
                    </span>
                  </p>
                )}
              </section>
            )}
            <section className="ui-sg-card" aria-label="Joining">
              <SwitchRow
                title="Join by domain"
                note={hasVerified ? "Anyone with a verified address joins as a member without an invite" : "Verify a domain first"}
                on={draft.joinByDomain}
                disabled={!hasVerified}
                onChange={(on) => update({ joinByDomain: on }, on ? "Joining by domain on" : "Joining by domain off")}
              />
            </section>
          </>
        )}
        <header className="ui-sg-head">
          <h2>Sign-in</h2>
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading sign-in" className="ui-sg-card">
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Require single sign-on (SAML)"
              note={<SettingsSkeletonLine width={360} bar={8} />}
              control={<SettingsSkeletonSwitch />}
            />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Two-step verification"
              note="Everyone without SSO adds a code from an authenticator app"
              control={<SettingsSkeletonSwitch />}
            />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Session length"
              note="How long people stay signed in without activity"
              control={<SettingsSkeletonControl className="ui-ss-select" />}
            />
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Sign-in">
            <SwitchRow
              title="Require single sign-on (SAML)"
              note={hasVerified ? "Members at a verified domain sign in through your identity provider" : "Verify a domain before turning on SSO"}
              on={draft.sso}
              disabled={!hasVerified}
              onChange={(on) => update({ sso: on }, on ? "Single sign-on required" : "Single sign-on off")}
            />
            <SwitchRow
              title="Two-step verification"
              note="Everyone without SSO adds a code from an authenticator app"
              on={draft.twoStep}
              onChange={(on) => update({ twoStep: on }, on ? "Two-step verification required" : "Two-step verification optional")}
            />
            <div className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Session length</b>
                <small>How long people stay signed in without activity</small>
              </span>
              <Select
                className="ui-ss-select"
                aria-label="Session length"
                value={draft.session}
                options={securitySessionLengths.map((length) => ({
                  value: length,
                  label: length,
                  icon: <Icon icon={Clock01Icon} size={16} />,
                }))}
                onChange={(session) => update({ session }, `Sessions last ${session}`)}
              />
            </div>
          </section>
        )}
        {loading ? (
          <>
            <header className="ui-sg-head">
              <h2>Identity provider</h2>
              <p>Copy these into Okta, Entra ID or Google Workspace, then paste the metadata URL they give you.</p>
            </header>
            <SettingsSkeletonCard label="Loading identity provider" className="ui-sg-card">
              {[
                ["Audience URI", "SP entity ID"],
                ["ACS URL", "Assertion consumer service"],
              ].map(([title, note]) => (
                <SettingsSkeletonRow
                  key={title}
                  row="ui-sg-row"
                  title={title}
                  note={note}
                  control={
                    <span className="ui-sg-control">
                      <SettingsSkeletonControl className="ui-sg-field ui-ss-readonly" />
                      <Button size="sm" variant="secondary" icon={<Icon icon={Copy01Icon} size={15} />} disabled>
                        Copy
                      </Button>
                    </span>
                  }
                />
              ))}
              <SettingsSkeletonRow
                row="ui-sg-row"
                title="Metadata URL"
                note="From your identity provider"
                control={<SettingsSkeletonControl className="ui-sg-field" />}
              />
            </SettingsSkeletonCard>
          </>
        ) : (
          draft.sso && (
            <>
              <header className="ui-sg-head ui-ss-rise">
                <h2>Identity provider</h2>
                <p>Copy these into Okta, Entra ID or Google Workspace, then paste the metadata URL they give you.</p>
              </header>
              <section className="ui-sg-card ui-ss-rise" aria-label="Identity provider">
                <CopyRow title="Audience URI" note="SP entity ID" value={AUDIENCE_URI} onCopy={copy} />
                <CopyRow title="ACS URL" note="Assertion consumer service" value={ACS_URL} onCopy={copy} />
                <label className="ui-sg-row">
                  <span className="ui-sg-label">
                    <b>Metadata URL</b>
                    <small>From your identity provider</small>
                  </span>
                  <TextField
                    className="ui-sg-field"
                    value={draft.metadataUrl}
                    placeholder="https://idp.example.com/metadata"
                    spellCheck={false}
                    onChange={(e) => {
                      const metadataUrl = e.target.value;
                      setDraft((d) => ({ ...d, metadataUrl }));
                    }}
                    onBlur={() => {
                      if (draft.metadataUrl === savedMetadata.current) return;
                      savedMetadata.current = draft.metadataUrl;
                      update({}, "Metadata URL saved");
                    }}
                  />
                </label>
              </section>
            </>
          )
        )}
        <header className="ui-sg-head ui-ss-head">
          <span>
            <h2>IP allowlist</h2>
            <p>Only let people in from these ranges. With none, every network can reach the workspace.</p>
          </span>
          {adding !== "range" && (
            <Button
              ref={addRef("range")}
              size="sm"
              variant="secondary"
              icon={<Icon icon={Add01Icon} size={15} />}
              disabled={loading}
              onClick={() => openAdd("range")}
            >
              Add range
            </Button>
          )}
        </header>
        {loading ? (
          <SkeletonEmpty label="Loading IP allowlist" title={88} text={300} action={92} />
        ) : draft.ipRanges.length === 0 && adding !== "range" ? (
          <EmptyState
            icon={Shield01Icon}
            title="No IP ranges"
            text="Every network can reach the workspace until you add a range."
            action={
              <Button variant="secondary" size="sm" icon={<Icon icon={Add01Icon} size={15} />} onClick={() => openAdd("range")}>
                Add range
              </Button>
            }
          />
        ) : (
          <section className="ui-sg-card" aria-label="IP allowlist">
            {draft.ipRanges.map((range) => (
              <div key={range} className="ui-sg-row ui-ss-domain">
                <code className="ui-ss-range">{range}</code>
                <button
                  type="button"
                  className="ui-as-icon-btn ui-ss-remove"
                  aria-label={`Remove ${range}`}
                  onClick={(e) => {
                    focusAfterRemove(e.currentTarget);
                    update({ ipRanges: draft.ipRanges.filter((r) => r !== range) }, "Range removed");
                  }}
                >
                  <Icon icon={Cancel01Icon} size={14} />
                </button>
              </div>
            ))}
            {adding === "range" && (
              <AddRow label="IP range" placeholder="203.0.113.0/24" value={entry} onChange={setEntry} onSubmit={submitAdd} onCancel={cancelAdd} />
            )}
          </section>
        )}
        <header className="ui-sg-head">
          <h2>Danger zone</h2>
        </header>
        <section className="ui-sg-card" aria-label="Danger zone">
          <div className="ui-sg-row">
            <span className="ui-sg-label">
              <b>Sign out everyone</b>
              <small>Ends every session in the workspace, yours included. People sign in again.</small>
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
                    onSignOutAll?.();
                    setConfirming(false);
                    showToast("Everyone was signed out");
                  }}
                >
                  Sign out now
                </button>
              </span>
            ) : (
              <button ref={signOutRef("signOut")} type="button" className="ui-sg-danger" disabled={loading} onClick={() => setConfirming(true)}>
                <Icon icon={Logout03Icon} size={15} />
                Sign out everyone
              </button>
            )}
          </div>
        </section>
      </div>
      {toast}
    </SettingsShell>
  );
}

function SwitchRow({
  title,
  note,
  on,
  disabled,
  onChange,
}: {
  title: string;
  note: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="ui-sg-row" data-disabled={disabled || undefined}>
      <span className="ui-sg-label">
        <b>{title}</b>
        <small>{note}</small>
      </span>
      <Switch aria-label={title} checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

function CopyRow({
  title,
  note,
  value,
  onCopy,
}: {
  title: string;
  note: string;
  value: string;
  /** Resolves whether the value reached the clipboard */
  onCopy: (value: string) => Promise<boolean>;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <div className="ui-sg-row">
      <span className="ui-sg-label">
        <b>{title}</b>
        <small>{note}</small>
      </span>
      <span className="ui-sg-control">
        <TextField className="ui-sg-field ui-ss-readonly" value={value} readOnly aria-label={title} onFocus={(e) => e.target.select()} />
        <Button
          size="sm"
          variant="secondary"
          icon={<Icon icon={copied ? Tick02Icon : Copy01Icon} size={15} />}
          onClick={async () => {
            if (await onCopy(value)) setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </span>
    </div>
  );
}

function AddRow({
  label,
  placeholder,
  value,
  onChange,
  onSubmit,
  onCancel,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}) {
  return (
    <form className="ui-sg-row ui-ss-add ui-ss-rise" onSubmit={onSubmit} onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <TextField
        className="ui-sg-field"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        spellCheck={false}
        autoFocus
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="ui-sg-control">
        <Button size="sm" variant="secondary" type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" type="submit" disabled={!value.trim()}>
          Add
        </Button>
      </span>
    </form>
  );
}
