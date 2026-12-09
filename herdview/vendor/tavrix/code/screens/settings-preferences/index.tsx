/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "../settings-general/index.css";
import "../settings-security/index.css";
import "../settings-models/index.css";
import "./index.css";

import { useMemo, useRef, useState } from "react";
import { Button } from "../../components/button";
import { SegmentedControl } from "../../components/segmented-control";
import { Select } from "../../components/select";
import { Switch } from "../../components/switch";
import { TextArea } from "../../components/text-area";
import {
  ChatsIcon,
  ComputerIcon,
  EmptyState,
  Flag,
  Icon,
  Loading,
  Moon02Icon,
  Skeleton,
  Sun03Icon,
  useToast,
  type HugeIcon,
} from "../app-shell";
import { Image01Icon, InformationCircleIcon, SidebarLeftIcon_r as Cancel01Icon, Tick02Icon } from "../app-shell/icons";
import { SparklesIcon } from "../agent-chat/icons";
import {
  SettingsShell,
  SettingsSkeletonArea,
  SettingsSkeletonCard,
  SettingsSkeletonControl,
  SettingsSkeletonGhost,
  SettingsSkeletonLine,
  SettingsSkeletonRow,
  SettingsSkeletonSwitch,
  type SettingsShellProps,
} from "../settings-general/settings-layout";
import { AutoExplainer, ModelPick, sampleProviders, type ModelProvider } from "../settings-models";
import { focusAfterRemove, useReturnFocus } from "../settings-security/focus";
import { AiBrain02Icon, GlobalSearchIcon } from "./icons";

/*
 * Settings Preferences – personal preferences in the settings shell: the default chat model (with an "Auto" nudge,
 * or how Auto works once it's picked) and image model, language and appearance, finding app actions on its own,
 * chat tools as tiles, custom instructions (on/off, two expandable fields saved on blur) and the memories the
 * assistant kept (forget one, or clear all after a confirm). Every change shows a toast.
 */

export type ChatToolId = "web" | "images" | "memory";
export type Memory = { id: string; text: string; saved: string };

export type Preferences = {
  /** A model id from `providers`, or "auto" */
  chatModel: string;
  imageModel: string;
  /** "English" | "Deutsch" | "Français" | "Español" */
  language: string;
  theme: "system" | "light" | "dark";
  /** Find app actions on its own (Beta) */
  findActions: boolean;
  tools: ChatToolId[];
  instructionsOn: boolean;
  /** Custom instructions: about you (up to 1500 characters) */
  about: string;
  /** Custom instructions: how it should answer (up to 1500 characters) */
  style: string;
  memories: Memory[];
};

export type SettingsPreferencesScreenProps = Omit<SettingsShellProps, "active" | "children"> & {
  /** Initial values (default: Claude Sonnet, GPT Image, English, System, web + images, three memories) */
  preferences?: Preferences;
  /** The workspace's model providers – the pickers offer the models that are on */
  providers?: ModelProvider[];
  /** Called with all preferences after every change */
  onSave?: (preferences: Preferences) => void;
  /** Skeleton cards in place of the data */
  loading?: boolean;
  /** No instructions and no memories yet */
  empty?: boolean;
};

export const defaultPreferences: Preferences = {
  chatModel: "claude-sonnet",
  imageModel: "gpt-image",
  language: "English",
  theme: "system",
  findActions: false,
  tools: ["web", "images"],
  instructionsOn: true,
  about: "I lead product design at Acme, a 40-person B2B SaaS company. I mostly ask about UX copy, research synthesis and planning.",
  style: "",
  memories: [
    { id: "m1", text: "Prefers answers in English, but German examples for customer-facing copy", saved: "2 days ago" },
    { id: "m2", text: "Works in Figma and Linear; the team ships every second Thursday", saved: "last week" },
    { id: "m3", text: "Likes short bullet points over long paragraphs", saved: "3 weeks ago" },
  ],
};

const languages = [
  { label: "English", flag: "gb" },
  { label: "Deutsch", flag: "de" },
  { label: "Français", flag: "fr" },
  { label: "Español", flag: "es" },
] as const;

const chatTools: { id: ChatToolId; label: string; note: string; icon: HugeIcon }[] = [
  { id: "web", label: "Web search", note: "Looks things up when it needs fresh facts", icon: GlobalSearchIcon },
  { id: "images", label: "Image generation", note: "Draws pictures when you ask for one", icon: Image01Icon },
  { id: "memory", label: "Memory", note: "Remembers things you tell it across chats", icon: AiBrain02Icon },
];

const INSTRUCTIONS_MAX = 1500;
/** Widths of the memory skeleton rows: [text, saved] */
const memorySkeletons: [number, number][] = [
  [392, 88],
  [348, 96],
  [264, 104],
];
type InstructionKey = "about" | "style";
const instructionFields: { key: InstructionKey; label: string; placeholder: string }[] = [
  { key: "about", label: "About you", placeholder: "What should the model know about you to answer better?" },
  {
    key: "style",
    label: "How it should answer",
    placeholder: "E.g. Short and direct. Bullet points for lists. Say when you're unsure.",
  },
];

const themeOptions = [
  { value: "system", label: "System", icon: <Icon icon={ComputerIcon} size={14} /> },
  { value: "light", label: "Light", icon: <Icon icon={Sun03Icon} size={14} /> },
  { value: "dark", label: "Dark", icon: <Icon icon={Moon02Icon} size={14} /> },
];

const nudgeText = (
  <span className="ui-sg-label">
    <b>Get more out of your plan with Auto</b>
    <small>It picks the right model for each message, so quick questions don&apos;t use up your credits.</small>
  </span>
);
const nudgeMark = (
  <span className="ui-spf-nudge__mark" aria-hidden="true">
    <Icon icon={SparklesIcon} size={16} />
  </span>
);
const actionsTitle = (
  <>
    Find app actions on its own <span className="ui-ss-badge ui-spf-beta">Beta</span>
  </>
);

export function SettingsPreferencesScreen({
  preferences = defaultPreferences,
  providers = sampleProviders,
  onSave,
  loading,
  empty,
  ...shellProps
}: SettingsPreferencesScreenProps) {
  const initial = (isEmpty?: boolean): Preferences =>
    isEmpty ? { ...preferences, about: "", style: "", memories: [] } : preferences;
  const [prefs, setPrefs] = useState(() => initial(empty));
  const [savedText, setSavedText] = useState(() => ({ about: initial(empty).about, style: initial(empty).style }));
  // Switching between sample data and the empty state starts over (adjusting state during render, like upstream)
  const [shownEmpty, setShownEmpty] = useState(empty);
  if (shownEmpty !== empty) {
    const next = initial(empty);
    setShownEmpty(empty);
    setPrefs(next);
    setSavedText({ about: next.about, style: next.style });
  }
  const [expanded, setExpanded] = useState<InstructionKey | null>(null);
  const [toast, showToast] = useToast();
  const [confirmClear, setConfirmClear] = useState(false);
  const focusRef = useReturnFocus(confirmClear && "clear");
  const memoriesRef = useRef<HTMLElement>(null);

  const save = (patch: Partial<Preferences>, message?: string) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    onSave?.(next);
    if (message) showToast(message);
  };
  const enabled = useMemo(
    () => providers.flatMap((p) => p.models.filter((m) => m.on).map((m) => ({ ...m, provider: p }))),
    [providers],
  );
  const chatModels = useMemo(() => enabled.filter((m) => m.kind === "chat"), [enabled]);
  const imageModels = enabled.filter((m) => m.kind === "image");
  const modelName = (id: string) => enabled.find((m) => m.id === id)?.name ?? id;
  const language = languages.find((l) => l.label === prefs.language) ?? languages[0];
  const saveInstructions = (key: InstructionKey) => {
    if (prefs[key] === savedText[key]) return;
    setSavedText((s) => ({ ...s, [key]: prefs[key] }));
    save({}, "Instructions saved");
  };
  const toggleTool = (id: ChatToolId) => {
    const on = !prefs.tools.includes(id);
    const label = chatTools.find((t) => t.id === id)?.label;
    save({ tools: on ? [...prefs.tools, id] : prefs.tools.filter((t) => t !== id) }, `${label} ${on ? "on" : "off"}`);
  };

  return (
    <SettingsShell active="Preferences" {...shellProps}>
      <div className="ui-as-page ui-sg ui-ss ui-sm ui-spf">
        <h1 className="ui-as-page-title">Preferences</h1>
        <p className="ui-as-page-sub">Make the assistant work the way you do.</p>
        <header className="ui-sg-head">
          <h2>Models</h2>
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading models" className="ui-sg-card">
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Default model"
              note="Picked whenever you start a new chat"
              control={<SettingsSkeletonControl className="ui-sm-pick" />}
            />
            <div className="ui-spf-nudge" data-skel="">
              {nudgeMark}
              {nudgeText}
              <Button size="sm" disabled>
                Switch to Auto
              </Button>
            </div>
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Image model"
              note="Used when you ask for a picture"
              control={<SettingsSkeletonControl className="ui-sm-pick" />}
            />
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Models">
            <div className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Default model</b>
                <small>Picked whenever you start a new chat</small>
              </span>
              <ModelPick
                label="Default model"
                value={prefs.chatModel}
                options={[
                  { id: "auto", name: "Auto", icon: SparklesIcon },
                  ...chatModels.map((m) => ({ id: m.id, name: m.name, logo: m.provider.logo })),
                ]}
                onChange={(id) => save({ chatModel: id }, `New chats use ${id === "auto" ? "Auto" : modelName(id)}`)}
              />
            </div>
            {prefs.chatModel === "auto" ? (
              <AutoExplainer models={chatModels} />
            ) : (
              <div className="ui-spf-nudge ui-ss-rise">
                {nudgeMark}
                {nudgeText}
                <Button size="sm" onClick={() => save({ chatModel: "auto" }, "New chats use Auto")}>
                  Switch to Auto
                </Button>
              </div>
            )}
            <div className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Image model</b>
                <small>Used when you ask for a picture</small>
              </span>
              <ModelPick
                label="Image model"
                value={prefs.imageModel}
                empty="None turned on"
                options={imageModels.map((m) => ({ id: m.id, name: m.name, logo: m.provider.logo }))}
                onChange={(id) => save({ imageModel: id }, `Pictures use ${modelName(id)}`)}
              />
            </div>
          </section>
        )}
        {loading ? (
          <>
            <SettingsSkeletonCard label="Loading language and appearance" className="ui-sg-card ui-spf-gap">
              <SettingsSkeletonRow
                row="ui-sg-row"
                title="Language"
                note="For menus and the assistant's answers"
                control={<SettingsSkeletonControl className="ui-spf-lang" />}
              />
              <SettingsSkeletonRow
                row="ui-sg-row"
                title="Appearance"
                note="System follows your device"
                control={
                  <SettingsSkeletonGhost>
                    <SegmentedControl
                      size="sm"
                      variant="tray"
                      aria-label="Appearance"
                      value="system"
                      onChange={() => {}}
                      options={themeOptions}
                    />
                  </SettingsSkeletonGhost>
                }
              />
            </SettingsSkeletonCard>
            <SettingsSkeletonCard label="Loading app actions" className="ui-sg-card ui-spf-gap">
              <SettingsSkeletonRow
                row="ui-sg-row"
                title={actionsTitle}
                note="The chat can use connected apps without you tagging them first"
                control={<SettingsSkeletonSwitch />}
              />
            </SettingsSkeletonCard>
          </>
        ) : (
          <>
            <section className="ui-sg-card ui-spf-gap" aria-label="Language and appearance">
              <div className="ui-sg-row">
                <span className="ui-sg-label">
                  <b>Language</b>
                  <small>For menus and the assistant&apos;s answers</small>
                </span>
                <Select
                  className="ui-spf-lang"
                  aria-label="Language"
                  value={language.label}
                  options={languages.map((l) => ({ value: l.label, label: l.label, icon: <Flag code={l.flag} /> }))}
                  onChange={(value) => save({ language: value }, `Language: ${value}`)}
                />
              </div>
              <div className="ui-sg-row">
                <span className="ui-sg-label">
                  <b>Appearance</b>
                  <small>System follows your device</small>
                </span>
                <SegmentedControl
                  size="sm"
                  variant="tray"
                  aria-label="Appearance"
                  value={prefs.theme}
                  onChange={(theme) =>
                    save(
                      { theme: theme as Preferences["theme"] },
                      theme === "system" ? "Following your system" : `${theme === "light" ? "Light" : "Dark"} mode`,
                    )
                  }
                  options={themeOptions}
                />
              </div>
            </section>
            <section className="ui-sg-card ui-spf-gap" aria-label="App actions">
              <div className="ui-sg-row">
                <span className="ui-sg-label">
                  <b>{actionsTitle}</b>
                  <small>The chat can use connected apps without you tagging them first</small>
                </span>
                <Switch
                  aria-label="Find app actions on its own"
                  checked={prefs.findActions}
                  onChange={() =>
                    save(
                      { findActions: !prefs.findActions },
                      prefs.findActions ? "App actions only when tagged" : "App actions found on their own",
                    )
                  }
                />
              </div>
            </section>
          </>
        )}
        <header className="ui-sg-head">
          <h2>Chat tools</h2>
          <p>Extra tools for your own chats. Agents bring their own.</p>
        </header>
        {loading ? (
          <Loading label="Loading chat tools" className="ui-spf-tools">
            {chatTools.map((tool) => (
              <div key={tool.id} className="ui-spf-tool" data-skel="">
                <span className="ui-spf-tool__top">
                  <Icon icon={tool.icon} size={16} />
                  <Skeleton width={16} height={16} radius={5} />
                </span>
                <b>{tool.label}</b>
                <small>{tool.note}</small>
              </div>
            ))}
          </Loading>
        ) : (
          <div className="ui-spf-tools" role="group" aria-label="Chat tools">
            {chatTools.map((tool) => {
              const on = prefs.tools.includes(tool.id);
              return (
                <button
                  key={tool.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  className="ui-spf-tool"
                  onClick={() => toggleTool(tool.id)}
                >
                  <span className="ui-spf-tool__top">
                    <Icon icon={tool.icon} size={16} />
                    <span className="ui-spf-check" aria-hidden="true">
                      {on && <Icon icon={Tick02Icon} size={11} />}
                    </span>
                  </span>
                  <b>{tool.label}</b>
                  <small>{tool.note}</small>
                </button>
              );
            })}
          </div>
        )}
        <header className="ui-sg-head">
          <h2>Custom instructions</h2>
          <p>Added to every message you send, so you don&apos;t have to repeat yourself.</p>
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading custom instructions" className="ui-sg-card">
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Use my instructions"
              note="Turn them off for a while without losing them"
              control={<SettingsSkeletonSwitch />}
            />
            <div className="ui-spf-fields">
              {instructionFields.map((field, i) => (
                <SettingsSkeletonArea key={field.key} lines={i ? ["48%"] : ["94%", "62%"]} labelled inside>
                  <TextArea
                    className="ui-spf-field"
                    label={field.label}
                    minRows={5}
                    maxRows={12}
                    expandable
                    maxLength={INSTRUCTIONS_MAX}
                    counter
                    defaultValue=""
                  />
                </SettingsSkeletonArea>
              ))}
            </div>
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Custom instructions">
            <div className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Use my instructions</b>
                <small>Turn them off for a while without losing them</small>
              </span>
              <Switch
                aria-label="Use my instructions"
                checked={prefs.instructionsOn}
                onChange={() =>
                  save(
                    { instructionsOn: !prefs.instructionsOn },
                    prefs.instructionsOn ? "Instructions paused" : "Instructions on",
                  )
                }
              />
            </div>
            <div className="ui-spf-fields" data-off={!prefs.instructionsOn || undefined}>
              {instructionFields.map((field) => (
                <TextArea
                  key={field.key}
                  className="ui-spf-field"
                  label={field.label}
                  minRows={5}
                  maxRows={12}
                  expandable
                  expandedRows={14}
                  expanded={expanded === field.key}
                  onExpandedChange={(open) => setExpanded(open ? field.key : null)}
                  maxLength={INSTRUCTIONS_MAX}
                  counter
                  value={prefs[field.key]}
                  placeholder={field.placeholder}
                  disabled={!prefs.instructionsOn}
                  onChange={(e) => {
                    const value = e.target.value;
                    setPrefs((p) => ({ ...p, [field.key]: value }));
                  }}
                  onBlur={() => saveInstructions(field.key)}
                />
              ))}
            </div>
          </section>
        )}
        <header className="ui-sg-head ui-ss-head">
          <span>
            <h2>Memory</h2>
            <p>What the assistant has kept from your chats. Only you can see it.</p>
          </span>
          {prefs.memories.length > 0 &&
            (confirmClear ? (
              <span className="ui-sg-control ui-ss-rise" onKeyDown={(e) => e.key === "Escape" && setConfirmClear(false)}>
                <Button size="sm" variant="secondary" onClick={() => setConfirmClear(false)}>
                  Cancel
                </Button>
                <button
                  type="button"
                  className="ui-sg-danger ui-sg-danger--solid"
                  autoFocus
                  onClick={() => {
                    focusAfterRemove(memoriesRef.current?.querySelector<HTMLElement>(".ui-ss-remove"));
                    setConfirmClear(false);
                    save({ memories: [] }, "Memory cleared");
                  }}
                >
                  Forget everything
                </button>
              </span>
            ) : (
              <Button ref={focusRef("clear")} size="sm" variant="secondary" disabled={loading} onClick={() => setConfirmClear(true)}>
                Clear all
              </Button>
            ))}
        </header>
        {!prefs.tools.includes("memory") && (
          <p className="ui-spf-note">
            <Icon icon={InformationCircleIcon} size={15} />
            <span>Memory is off, so nothing new is kept. Turn it on under Chat tools.</span>
          </p>
        )}
        {loading ? (
          <SettingsSkeletonCard label="Loading memories" className="ui-sg-card">
            {memorySkeletons.map(([text, saved], i) => (
              <SettingsSkeletonRow
                key={i}
                row="ui-sg-row"
                className="ui-ss-domain ui-spf-memory"
                title={<SettingsSkeletonLine width={text} />}
                note={<SettingsSkeletonLine width={saved} bar={8} />}
              />
            ))}
          </SettingsSkeletonCard>
        ) : prefs.memories.length === 0 ? (
          <EmptyState
            icon={AiBrain02Icon}
            title="No memories yet"
            text="What the assistant keeps from your chats shows up here."
            action={
              prefs.tools.includes("memory") ? (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Icon icon={ChatsIcon} size={15} />}
                  onClick={() => shellProps.onNavigate?.("Back to app")}
                >
                  Start a chat
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Icon icon={AiBrain02Icon} size={15} />}
                  onClick={() => save({ tools: [...prefs.tools, "memory"] }, "Memory on")}
                >
                  Turn on memory
                </Button>
              )
            }
          />
        ) : (
          <section ref={memoriesRef} className="ui-sg-card" aria-label="Memories">
            {prefs.memories.map((memory) => (
              <div key={memory.id} className="ui-sg-row ui-ss-domain ui-spf-memory">
                <span className="ui-sg-label">
                  <b>{memory.text}</b>
                  <small>Saved {memory.saved}</small>
                </span>
                <button
                  type="button"
                  className="ui-as-icon-btn ui-ss-remove"
                  aria-label={`Forget: ${memory.text}`}
                  onClick={(e) => {
                    focusAfterRemove(e.currentTarget);
                    save({ memories: prefs.memories.filter((m) => m.id !== memory.id) }, "Forgotten");
                  }}
                >
                  <Icon icon={Cancel01Icon} size={14} />
                </button>
              </div>
            ))}
          </section>
        )}
      </div>
      {toast}
    </SettingsShell>
  );
}
