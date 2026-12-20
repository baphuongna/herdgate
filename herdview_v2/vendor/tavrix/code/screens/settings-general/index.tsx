/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "../../components/button";
import { TextArea } from "../../components/text-area";
import { TextField } from "../../components/text-field";
import { Icon, Skeleton, useToast } from "../app-shell";
import { Delete02Icon, SidebarLeftIcon_r as Cancel01Icon } from "../app-shell/icons";
import { Upload04Icon } from "./settings-icons";
import {
  SettingsShell,
  SettingsSkeletonArea,
  SettingsSkeletonCard,
  SettingsSkeletonControl,
  SettingsSkeletonLine,
  SettingsSkeletonRow,
  type SettingsShellProps,
} from "./settings-layout";

/*
 * Settings General – the workspace's basics in the settings shell: icon (upload / replace / remove, PNG or JPEG
 * under 512 KB), name and URL (saved on blur, the URL slugified), the company context added to every chat (with a
 * rough token count) and a danger zone that deletes the workspace after you type its name. Every save shows a toast.
 */

export type SettingsWorkspace = {
  name: string;
  /** The part after app.workspace.ai/ */
  slug: string;
  /** Company context added to every chat */
  context: string;
  /** Image URL; without one the first letter of the name shows */
  icon?: string;
};

export type SettingsGeneralScreenProps = Omit<SettingsShellProps, "active" | "children" | "workspace"> & {
  /** Initial values (default Acme / acme / no context); the shell shows its name */
  workspace?: SettingsWorkspace;
  /** Called with the whole workspace after a change was saved (blur, icon, context) */
  onSave?: (workspace: SettingsWorkspace) => void;
  /** Called once the deletion is confirmed */
  onDelete?: () => void;
  /** Skeleton cards in place of the data */
  loading?: boolean;
};

const defaultWorkspace: SettingsWorkspace = { name: "Acme", slug: "acme", context: "" };
const URL_PREFIX = "app.workspace.ai/";
const CONTEXT_MAX = 2000;
const ICON_MAX_BYTES = 512 * 1024;

/* While typing: lower-case and turn anything outside a–z, 0–9 into "-" without trimming, so "acme corp" can be
   typed; slugify (on blur) also trims the ends. */
const slugDraft = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40);
const slugify = (text: string) => slugDraft(text).replace(/^-+|-+$/g, "");
const initial = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? "";

const CONTEXT_HINT =
  "Two or three short paragraphs work best: what the company does, how it's organised and the terms people use. Leave out slogans and history.";

export function SettingsGeneralScreen({
  workspace = defaultWorkspace,
  onSave,
  onDelete,
  loading,
  ...shellProps
}: SettingsGeneralScreenProps) {
  const [draft, setDraft] = useState(workspace);
  /* The last saved values: the ref for comparing inside handlers, the state for what renders from them */
  const savedRef = useRef(workspace);
  const [saved, setSaved] = useState(workspace);
  const [toast, showToast] = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [contextExpanded, setContextExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const deleteRef = useRef<HTMLButtonElement>(null);
  const uploadRef = useRef<HTMLButtonElement>(null);
  /* The object URL made for the uploaded icon: revoked when it's replaced or removed, and on unmount */
  const iconUrlRef = useRef<string | null>(null);
  const setIconUrl = (url: string | null) => {
    if (iconUrlRef.current) URL.revokeObjectURL(iconUrlRef.current);
    iconUrlRef.current = url;
  };
  useEffect(
    () => () => {
      if (iconUrlRef.current) URL.revokeObjectURL(iconUrlRef.current);
      iconUrlRef.current = null;
    },
    [],
  );

  const closeConfirm = () => {
    setConfirming(false);
    setConfirmText("");
    setTimeout(() => deleteRef.current?.focus());
  };
  const set = (key: "name" | "slug" | "context", value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const save = (next: SettingsWorkspace = draft, message = "Workspace updated") => {
    if (!next.name.trim()) {
      setDraft((d) => ({ ...d, name: savedRef.current.name }));
      showToast("A workspace needs a name");
      return;
    }
    if (JSON.stringify(next) !== JSON.stringify(savedRef.current)) {
      savedRef.current = next;
      setSaved(next);
      onSave?.(next);
      showToast(message);
    }
  };
  const pickIcon = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > ICON_MAX_BYTES) {
      showToast("Pick an image under 512 KB");
      return;
    }
    const url = URL.createObjectURL(file);
    setIconUrl(url);
    const next = { ...draft, icon: url };
    setDraft(next);
    save(next, "Icon updated");
  };
  const removeIcon = () => {
    setIconUrl(null);
    const next = { ...draft, icon: undefined };
    setDraft(next);
    save(next, "Icon removed");
    setTimeout(() => uploadRef.current?.focus());
  };
  const tokens = Math.ceil(draft.context.trim().length / 4);
  const confirmed = confirmText.trim() === saved.name.trim();

  return (
    <SettingsShell active="General" workspace={draft.name || "Workspace"} {...shellProps}>
      <div className="ui-as-page ui-sg">
        <h1 className="ui-as-page-title">General</h1>
        <p className="ui-as-page-sub">Set up the basics of your workspace.</p>
        {loading ? (
          <SettingsSkeletonCard label="Loading workspace" className="ui-sg-card">
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Workspace icon"
              note="Square, PNG or JPEG, up to 512 KB"
              control={
                <span className="ui-sg-control">
                  <Skeleton width={36} height={36} radius={10} />
                  <Button size="sm" variant="secondary" icon={<Icon icon={Upload04Icon} size={15} />} disabled>
                    Upload
                  </Button>
                </span>
              }
            />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Workspace name"
              note="Shown in the sidebar and in invites"
              control={<SettingsSkeletonControl className="ui-sg-field" />}
            />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Workspace URL"
              note="Changing it breaks links people have saved"
              control={<SettingsSkeletonControl className="ui-sg-field" />}
            />
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Workspace">
            <div className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Workspace icon</b>
                <small>Square, PNG or JPEG, up to 512 KB</small>
              </span>
              <span className="ui-sg-control">
                <span className="ui-sg-icon">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, like upstream */}
                  {draft.icon ? <img src={draft.icon} alt="" /> : <span aria-hidden="true">{initial(draft.name) || "?"}</span>}
                  {draft.icon && (
                    <button type="button" className="ui-sg-icon__remove" aria-label="Remove icon" onClick={removeIcon}>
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
                  {draft.icon ? "Replace" : "Upload"}
                </Button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={pickIcon} />
              </span>
            </div>
            <label className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Workspace name</b>
                <small>Shown in the sidebar and in invites</small>
              </span>
              <TextField
                className="ui-sg-field"
                value={draft.name}
                maxLength={60}
                onChange={(e) => set("name", e.target.value)}
                onBlur={() => save()}
              />
            </label>
            <label className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Workspace URL</b>
                <small>Changing it breaks links people have saved</small>
              </span>
              <TextField
                className="ui-sg-field"
                prefix={URL_PREFIX}
                value={draft.slug}
                aria-label="Workspace URL"
                spellCheck={false}
                onChange={(e) => set("slug", slugDraft(e.target.value))}
                onBlur={() => {
                  /* An emptied address falls back to the name's slug (upstream saved it but left the field empty) */
                  const next = { ...draft, slug: slugify(draft.slug) || slugify(draft.name) || "workspace" };
                  if (next.slug !== draft.slug) setDraft(next);
                  save(next, "Address updated");
                }}
              />
            </label>
          </section>
        )}
        <header className="ui-sg-head">
          <h2>Company context</h2>
          <p>
            Added to every chat in this workspace, so the assistant already knows how your company works. Keep it short
            – it counts toward every message.
          </p>
        </header>
        {loading ? (
          <SettingsSkeletonArea label="Loading company context" lines={["92%", "84%", "58%"]}>
            <TextArea
              minRows={6}
              maxRows={14}
              expandable
              maxLength={CONTEXT_MAX}
              counter
              defaultValue=""
              aria-label="Company context"
              hint={CONTEXT_HINT}
            />
          </SettingsSkeletonArea>
        ) : (
          <TextArea
            minRows={6}
            maxRows={14}
            expandable
            expandedRows={16}
            expanded={contextExpanded}
            onExpandedChange={setContextExpanded}
            maxLength={CONTEXT_MAX}
            counter
            value={draft.context}
            placeholder="E.g. We have three business units – Sales, Operations and Finance. Common terms: CRM (customer relationship management), SLA (service level agreement). Regional leads escalate to the COO."
            aria-label="Company context"
            hint={(draft.context.length > 0 ? `About ${tokens} tokens per message. ` : "") + CONTEXT_HINT}
            onChange={(e) => set("context", e.target.value)}
            onBlur={() => save(draft, "Context saved")}
          />
        )}
        <header className="ui-sg-head">
          <h2>Danger zone</h2>
        </header>
        <section className="ui-sg-card ui-sg-card--danger" aria-label="Danger zone">
          <div className="ui-sg-row">
            <span className="ui-sg-label">
              <b>Delete workspace</b>
              <small>
                {loading ? (
                  <SettingsSkeletonLine width={300} bar={8} />
                ) : (
                  `All chats, files and agents of ${saved.name} go for good, for every member.`
                )}
              </small>
            </span>
            {!confirming && (
              <button ref={deleteRef} type="button" className="ui-sg-danger" disabled={loading} onClick={() => setConfirming(true)}>
                <Icon icon={Delete02Icon} size={15} />
                Delete workspace
              </button>
            )}
          </div>
          {confirming && (
            <form
              className="ui-sg-confirm"
              onKeyDown={(e) => {
                if (e.key === "Escape") closeConfirm();
              }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!confirmed) return;
                onDelete?.();
                showToast(`${saved.name} deleted`);
                closeConfirm();
              }}
            >
              <label>
                <span>
                  Type <b>{saved.name}</b> to confirm
                </span>
                <TextField
                  className="ui-sg-field"
                  value={confirmText}
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => setConfirmText(e.target.value)}
                />
              </label>
              <span className="ui-sg-control">
                <Button size="sm" variant="secondary" type="button" onClick={closeConfirm}>
                  Cancel
                </Button>
                <button type="submit" className="ui-sg-danger ui-sg-danger--solid" disabled={!confirmed}>
                  Delete for good
                </button>
              </span>
            </form>
          )}
        </section>
      </div>
      {toast}
    </SettingsShell>
  );
}
