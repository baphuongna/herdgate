/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "../settings-general/index.css";
import "../settings-security/index.css";
import "./index.css";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "../../components/button";
import { SegmentedControl } from "../../components/segmented-control";
import { Select } from "../../components/select";
import { Switch } from "../../components/switch";
import { TextField } from "../../components/text-field";
import { defaultModels, ModelWheel, type WheelModel } from "../../illustrations/model-wheel";
import {
  EmptyState,
  Icon,
  Loading,
  Skeleton,
  useToast,
  UserIcon,
  UserMultiple02Icon,
  type HugeIcon,
} from "../app-shell";
import { ArrowDown01Icon, Globe02Icon, Search01Icon, SidebarLeftIcon_r as Cancel01Icon, Tick02Icon } from "../app-shell/icons";
import { AiBrain01Icon, SparklesIcon } from "../agent-chat/icons";
import { Add01Icon } from "../evals/icons";
import { Shield01Icon } from "../settings-general/settings-icons";
import {
  SettingsShell,
  SettingsSkeletonCard,
  SettingsSkeletonControl,
  SettingsSkeletonLine,
  SettingsSkeletonRow,
  SettingsSkeletonSwitch,
  type SettingsShellProps,
} from "../settings-profile/settings-rows";
import { ClaudeLogo, EuFlag, GeminiLogo, Key01Icon, Key02Icon, MistralLogo, OpenAILogo } from "./logos";
import { SkeletonEmpty } from "../settings-security";
import { focusAfterRemove, useReturnFocus } from "../settings-security/focus";

/*
 * Settings Models – which models people in the workspace can use: the default chat model (Auto explains itself next
 * to a Model Wheel of the models it picks from) and image model, every provider's models grouped by where they're
 * hosted, each with a switch and an access menu, custom models on your own endpoint and your own API keys.
 * Every change calls onSave and shows a toast; a default that is switched off falls back (chat → Auto).
 */

export type ModelKind = "chat" | "image";
export type ModelRegion = "eu" | "global" | "custom";

export type SettingsModel = {
  id: string;
  name: string;
  kind: ModelKind;
  /** Switched on for the workspace */
  on: boolean;
  /** Who may use it – one of modelAccessOptions */
  access: string;
  /** Runs on the workspace's own endpoint */
  custom?: boolean;
};

export type ModelProvider = {
  id: string;
  name: string;
  region: ModelRegion;
  /** The provider's mark (a 15px SVG); without one a key icon shows */
  logo?: ReactNode;
  models: SettingsModel[];
};

export type ModelApiKey = { provider: string; masked: string; added: string };

export type ModelSettingsState = {
  providers: ModelProvider[];
  defaultChat: string;
  defaultImage: string;
  keys: ModelApiKey[];
};

export type SettingsModelsScreenProps = Omit<SettingsShellProps, "active" | "children"> & {
  /** Providers with their models (the sample list when left out) */
  providers?: ModelProvider[];
  /** Model id of the default chat model, or "auto" */
  defaultChat?: string;
  /** Model id of the default image model */
  defaultImage?: string;
  /** The workspace's own API keys, already masked */
  keys?: ModelApiKey[];
  /** Called with providers, defaults and keys whenever something changes */
  onSave?: (state: ModelSettingsState) => void;
  /** The defaults, providers and keys as gray shapes */
  loading?: boolean;
  /** No models yet: defaults on Auto, “No models yet” and “No API keys” */
  empty?: boolean;
};

export const sampleProviders: ModelProvider[] = [
  {
    id: "anthropic",
    name: "Anthropic",
    region: "eu",
    logo: <ClaudeLogo />,
    models: [
      { id: "claude-opus", name: "Claude Opus 5.5", kind: "chat", on: true, access: "Everyone" },
      { id: "claude-sonnet", name: "Claude Sonnet 5.5", kind: "chat", on: true, access: "Everyone" },
      { id: "claude-haiku", name: "Claude Haiku 5.5", kind: "chat", on: true, access: "Everyone" },
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    region: "eu",
    logo: <OpenAILogo />,
    models: [
      { id: "gpt-6", name: "GPT-6", kind: "chat", on: true, access: "Everyone" },
      { id: "gpt-6-mini", name: "GPT-6 mini", kind: "chat", on: true, access: "Everyone" },
      { id: "gpt-5-6", name: "GPT-5.6", kind: "chat", on: false, access: "Everyone" },
      { id: "gpt-image", name: "GPT Image 2", kind: "image", on: true, access: "Everyone" },
    ],
  },
  {
    id: "mistral",
    name: "Mistral",
    region: "eu",
    logo: <MistralLogo />,
    models: [
      { id: "mistral-large", name: "Mistral Large 3", kind: "chat", on: false, access: "Everyone" },
      { id: "mistral-medium", name: "Mistral Medium 3", kind: "chat", on: false, access: "Everyone" },
    ],
  },
  {
    id: "google",
    name: "Google",
    region: "global",
    logo: <GeminiLogo />,
    models: [
      { id: "gemini-pro", name: "Gemini 3 Pro", kind: "chat", on: true, access: "Engineering" },
      { id: "gemini-flash", name: "Gemini 3 Flash", kind: "chat", on: false, access: "Everyone" },
      { id: "imagen", name: "Imagen 5", kind: "image", on: false, access: "Everyone" },
    ],
  },
];


export const modelAccessOptions: { label: string; icon: HugeIcon }[] = [
  { label: "Everyone", icon: UserMultiple02Icon },
  { label: "Admins only", icon: Shield01Icon },
  { label: "Engineering", icon: UserIcon },
  { label: "Design", icon: UserIcon },
  { label: "Sales", icon: UserIcon },
];

/* The Model Wheel mark of each provider */
const wheelBrand: Record<string, string> = { anthropic: "Claude", openai: "ChatGPT", google: "Gemini", mistral: "Mistral" };

const regions: { id: ModelRegion; title: string; note: string }[] = [
  { id: "eu", title: "Hosted in the EU", note: "Zero data retention, data stays in Frankfurt" },
  { id: "global", title: "Global", note: "Runs where the provider runs it, mostly in the US" },
  { id: "custom", title: "Your own", note: "Models on your own endpoints" },
];

/* The loading shapes: provider name widths, and model name widths of the open first card */
const skeletonRegions = [
  { region: regions[0], providers: [{ name: 76, models: [112, 124, 108] }, { name: 56 }, { name: 60 }] },
  { region: regions[1], providers: [{ name: 52 }] },
];
const skeletonNotes = [168, 176, 160];

const keyProvider = (key: string) =>
  /^sk-ant-/.test(key)
    ? "anthropic"
    : /^sk-/.test(key)
      ? "openai"
      : /^AIza/.test(key)
        ? "google"
        : /^[A-Za-z0-9]{32}$/.test(key)
          ? "mistral"
          : null;
const maskKey = (key: string) => `${key.slice(0, key.startsWith("sk-ant-") ? 7 : 3)}…${key.slice(-4)}`;
const ENDPOINT = /^https:\/\/[^\s/]+\.[^\s]+$/;

type Filter = "all" | ModelKind | "custom";
type FormKind = "model" | "key";
/** A model with its provider */
export type ModelRef = SettingsModel & { provider: ModelProvider };

const emptyDraft = { name: "", url: "", key: "" };

export function SettingsModelsScreen({
  providers: givenProviders = sampleProviders,
  defaultChat: givenChat = "auto",
  defaultImage: givenImage = "gpt-image",
  keys: givenKeys = [],
  onSave,
  loading,
  empty,
  ...shellProps
}: SettingsModelsScreenProps) {
  const [providers, setProviders] = useState(empty ? [] : givenProviders);
  const [defaultChat, setDefaultChat] = useState(empty ? "auto" : givenChat);
  const [defaultImage, setDefaultImage] = useState(empty ? "" : givenImage);
  const [keys, setKeys] = useState(empty ? [] : givenKeys);
  const [open, setOpen] = useState(() => new Set([givenProviders[0]?.id]));
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<FormKind | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  /* Switching between sample data and empty starts over, like upstream */
  const [wasEmpty, setWasEmpty] = useState(empty);
  if (wasEmpty !== empty) {
    setWasEmpty(empty);
    setProviders(empty ? [] : givenProviders);
    setDefaultChat(empty ? "auto" : givenChat);
    setDefaultImage(empty ? "" : givenImage);
    setKeys(empty ? [] : givenKeys);
  }
  const [toast, showToast] = useToast();
  const opener = useReturnFocus<FormKind>(form);
  const customIds = useRef(0);

  const save = (change: Partial<ModelSettingsState>, message?: string) => {
    onSave?.({ providers, defaultChat, defaultImage, keys, ...change });
    if (message) showToast(message);
  };
  const allModels: ModelRef[] = providers.flatMap((provider) => provider.models.map((model) => ({ ...model, provider })));
  const findModel = (id: string) => allModels.find((model) => model.id === id);

  const updateModel = (id: string, change: Partial<SettingsModel>, message: string) => {
    const next = providers.map((provider) => ({
      ...provider,
      models: provider.models.map((model) => (model.id === id ? { ...model, ...change } : model)),
    }));
    setProviders(next);
    let chat = defaultChat;
    let image = defaultImage;
    /* A default that is switched off falls back: chat to Auto, image to the first image model still on */
    if (change.on === false && id === defaultChat) chat = "auto";
    if (change.on === false && id === defaultImage)
      image = next.flatMap((provider) => provider.models).find((model) => model.kind === "image" && model.on)?.id ?? "";
    setDefaultChat(chat);
    setDefaultImage(image);
    save(
      { providers: next, defaultChat: chat, defaultImage: image },
      message +
        (chat === defaultChat ? (image === defaultImage ? "" : " – default image model changed") : " – default chat is Auto again"),
    );
  };

  const needle = query.trim().toLowerCase();
  const matches = (model: SettingsModel, provider: ModelProvider) =>
    (filter === "all" || (filter === "custom" ? model.custom : model.kind === filter && !model.custom)) &&
    (!needle || model.name.toLowerCase().includes(needle) || provider.name.toLowerCase().includes(needle));
  const toggleProvider = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const closeForm = () => {
    setForm(null);
    setDraft(emptyDraft);
  };

  const addModel = (e: FormEvent) => {
    e.preventDefault();
    const name = draft.name.trim();
    if (!name) return showToast("Give the model a name");
    if (!ENDPOINT.test(draft.url.trim())) return showToast("Enter an https:// endpoint");
    const model: SettingsModel = {
      id: `custom-${++customIds.current}`,
      name,
      kind: "chat",
      on: true,
      access: "Admins only",
      custom: true,
    };
    const own = providers.find((provider) => provider.region === "custom");
    const next = own
      ? providers.map((provider) => (provider === own ? { ...provider, models: [...provider.models, model] } : provider))
      : [...providers, { id: "custom", name: "Custom endpoints", region: "custom" as const, models: [model] }];
    setProviders(next);
    setOpen((current) => new Set(current).add("custom"));
    if (filter !== "all" && filter !== "custom") setFilter("all");
    save({ providers: next }, `${name} added – admins can use it`);
    closeForm();
  };

  const addKey = (e: FormEvent) => {
    e.preventDefault();
    const key = draft.key.trim();
    const provider = keyProvider(key);
    if (!provider) return showToast("That doesn't look like an Anthropic, OpenAI, Google or Mistral key");
    const next = [...keys.filter((k) => k.provider !== provider), { provider, masked: maskKey(key), added: "Just now" }];
    setKeys(next);
    save({ keys: next }, `${providers.find((p) => p.id === provider)?.name ?? "Provider"} key saved`);
    closeForm();
  };

  const chatModels = allModels.filter((model) => model.kind === "chat" && model.on);
  const imageModels = allModels.filter((model) => model.kind === "image" && model.on);
  const shown = providers
    .map((provider) => ({ provider, models: provider.models.filter((model) => matches(model, provider)) }))
    .filter((group) => group.models.length > 0);

  return (
    <SettingsShell active="Models" {...shellProps}>
      <div className="ui-as-page ui-sg ui-ss ui-sm">
        <h1 className="ui-as-page-title">Models</h1>
        <p className="ui-as-page-sub">Choose the models people in your workspace can use.</p>
        <header className="ui-sg-head">
          <h2>Defaults</h2>
        </header>
        {loading ? (
          <SettingsSkeletonCard label="Loading defaults" className="ui-sg-card">
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Chat model"
              note="Every new chat starts with it. People can pick their own in their preferences."
              control={<SettingsSkeletonControl className="ui-sm-pick" />}
            />
            <AutoExplainer models={[]} loading />
            <SettingsSkeletonRow
              row="ui-sg-row"
              title="Image model"
              note="Used when someone asks for a picture"
              control={<SettingsSkeletonControl className="ui-sm-pick" />}
            />
          </SettingsSkeletonCard>
        ) : (
          <section className="ui-sg-card" aria-label="Defaults">
            <div className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Chat model</b>
                <small>Every new chat starts with it. People can pick their own in their preferences.</small>
              </span>
              <ModelPick
                label="Default chat model"
                value={defaultChat}
                options={[
                  { id: "auto", name: "Auto", icon: SparklesIcon },
                  ...chatModels.map((model) => ({ id: model.id, name: model.name, logo: model.provider.logo })),
                ]}
                onChange={(id) => {
                  setDefaultChat(id);
                  save({ defaultChat: id }, `New chats use ${id === "auto" ? "Auto" : findModel(id)?.name}`);
                }}
              />
            </div>
            {defaultChat === "auto" && <AutoExplainer models={chatModels} />}
            <div className="ui-sg-row">
              <span className="ui-sg-label">
                <b>Image model</b>
                <small>Used when someone asks for a picture</small>
              </span>
              <ModelPick
                label="Default image model"
                value={defaultImage}
                empty="No image model on"
                options={imageModels.map((model) => ({ id: model.id, name: model.name, logo: model.provider.logo }))}
                onChange={(id) => {
                  setDefaultImage(id);
                  save({ defaultImage: id }, `Pictures use ${findModel(id)?.name}`);
                }}
              />
            </div>
          </section>
        )}
        <div className="ui-sm-bar">
          <SegmentedControl
            size="sm"
            variant="tray"
            aria-label="Filter models"
            value={filter}
            onChange={(value) => setFilter(value as Filter)}
            options={[
              { value: "all", label: "All" },
              { value: "chat", label: "Chat" },
              { value: "image", label: "Image" },
              { value: "custom", label: "Custom" },
            ]}
          />
          <TextField
            className="ui-sm-search"
            type="search"
            prefix={<Icon icon={Search01Icon} size={15} />}
            value={query}
            placeholder="Search models…"
            aria-label="Search models"
            onChange={(e) => setQuery(e.target.value)}
            clearable
          />
          <Button
            ref={opener("model")}
            size="sm"
            variant="secondary"
            icon={<Icon icon={Add01Icon} size={15} />}
            aria-expanded={form === "model"}
            disabled={loading}
            onClick={() => setForm((current) => (current === "model" ? null : "model"))}
          >
            Custom model
          </Button>
        </div>
        {form === "model" && (
          <form className="ui-sg-card ui-sm-form ui-ss-rise" onSubmit={addModel} onKeyDown={(e) => e.key === "Escape" && closeForm()}>
            <b>Add a custom model</b>
            <span>Any endpoint that speaks the OpenAI chat format works. Only admins can use it until you share it.</span>
            <div className="ui-sm-form__fields">
              <TextField
                className="ui-sg-field"
                value={draft.name}
                placeholder="Name, e.g. Acme Llama"
                aria-label="Model name"
                autoFocus
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              />
              <TextField
                className="ui-sg-field"
                value={draft.url}
                placeholder="https://llm.acme.com/v1"
                aria-label="Endpoint"
                spellCheck={false}
                onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value }))}
              />
              <span className="ui-sg-control">
                <Button size="sm" variant="secondary" type="button" onClick={closeForm}>
                  Cancel
                </Button>
                <Button size="sm" type="submit" disabled={!draft.name.trim() || !draft.url.trim()}>
                  Add model
                </Button>
              </span>
            </div>
          </form>
        )}
        {loading && (
          <Loading label="Loading models">
            {skeletonRegions.map(({ region, providers: shapes }) => (
              <section key={region.id} className="ui-sm-region" aria-label={region.title}>
                <h3 className="ui-sm-region__head">
                  {region.id === "eu" ? <EuFlag /> : <Icon icon={Globe02Icon} size={15} />}
                  {region.title}
                  <small>{region.note}</small>
                </h3>
                {shapes.map((shape, i) => (
                  <div key={i} className="ui-sg-card ui-sm-provider" data-open={shape.models ? "" : undefined} data-skel="">
                    <div className="ui-sm-provider__head">
                      <Skeleton width={28} height={28} radius={8} />
                      <b>
                        <SettingsSkeletonLine width={shape.name} />
                      </b>
                      <Skeleton width={52} height={20} radius={999} />
                      <Icon icon={ArrowDown01Icon} size={15} />
                    </div>
                    {shape.models && (
                      <div className="ui-sm-models">
                        <div>
                          {shape.models.map((width, j) => (
                            <SettingsSkeletonRow
                              key={j}
                              row="ui-sg-row"
                              className="ui-sm-model"
                              title={<SettingsSkeletonLine width={width} />}
                              note={<SettingsSkeletonLine width={skeletonNotes[j]} bar={8} />}
                              control={
                                <span className="ui-sg-control">
                                  <SettingsSkeletonControl className="ui-sm-access" />
                                  <SettingsSkeletonSwitch />
                                </span>
                              }
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </section>
            ))}
          </Loading>
        )}
        {!loading &&
          regions.map((region) => {
            const groups = shown.filter((group) => group.provider.region === region.id);
            if (!groups.length) return null;
            return (
              <section key={region.id} className="ui-sm-region" aria-label={region.title}>
                <h3 className="ui-sm-region__head">
                  {region.id === "eu" ? <EuFlag /> : <Icon icon={region.id === "global" ? Globe02Icon : Key01Icon} size={15} />}
                  {region.title}
                  <small>{region.note}</small>
                </h3>
                {groups.map(({ provider, models }) => {
                  /* Searching opens every card with a match */
                  const isOpen = open.has(provider.id) || !!needle;
                  const on = provider.models.filter((model) => model.on).length;
                  return (
                    <div key={provider.id} className="ui-sg-card ui-sm-provider" data-open={isOpen || undefined}>
                      <button
                        type="button"
                        className="ui-sm-provider__head"
                        aria-expanded={isOpen}
                        onClick={() => toggleProvider(provider.id)}
                      >
                        <span className="ui-ss-tile ui-sm-logo" aria-hidden="true">
                          {provider.logo ?? <Icon icon={Key01Icon} size={15} />}
                        </span>
                        <b title={provider.name}>{provider.name}</b>
                        <span className="ui-ss-badge">
                          {on}/{provider.models.length} on
                        </span>
                        <Icon icon={ArrowDown01Icon} size={15} />
                      </button>
                      <div className="ui-sm-models" inert={!isOpen}>
                        <div>
                          {models.map((model) => (
                            <div key={model.id} className="ui-sg-row ui-sm-model" data-off={!model.on || undefined}>
                              <span className="ui-sg-label">
                                <b>
                                  {model.name}
                                  {model.kind === "image" && <span className="ui-ss-badge">Image</span>}
                                  {(model.id === defaultChat || model.id === defaultImage) && (
                                    <span className="ui-ss-badge">Default</span>
                                  )}
                                </b>
                                <small>
                                  {model.custom
                                    ? "Your endpoint"
                                    : `Hosted by ${provider.name}${provider.region === "eu" ? " in the EU" : ""}`}
                                </small>
                              </span>
                              <span className="ui-sg-control">
                                <Select
                                  className="ui-sm-access"
                                  aria-label={`Who can use ${model.name}`}
                                  value={model.access}
                                  options={modelAccessOptions.map((option) => ({
                                    value: option.label,
                                    label: option.label,
                                    icon: <Icon icon={option.icon} size={16} />,
                                  }))}
                                  onChange={(access) =>
                                    updateModel(model.id, { access }, `${model.name}: ${access.toLowerCase()}`)
                                  }
                                />
                                <Switch
                                  aria-label={model.name}
                                  checked={model.on}
                                  onChange={() => updateModel(model.id, { on: !model.on }, `${model.name} ${model.on ? "off" : "on"}`)}
                                />
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </section>
            );
          })}
        {!loading &&
          shown.length === 0 &&
          form !== "model" &&
          (allModels.length === 0 || (filter === "custom" && !needle) ? (
            <EmptyState
              icon={AiBrain01Icon}
              title={allModels.length === 0 ? "No models yet" : "No custom models yet"}
              text={
                allModels.length === 0
                  ? "Models from your providers show up here, each with who may use it."
                  : "Add a model that runs on your own endpoint."
              }
              action={
                <Button variant="secondary" size="sm" icon={<Icon icon={Add01Icon} size={15} />} onClick={() => setForm("model")}>
                  Custom model
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Search01Icon}
              title="No models found"
              text={needle ? `No models match “${query.trim()}”.` : "No models of this kind."}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Clear search
                </Button>
              }
            />
          ))}
        <header className="ui-sg-head ui-ss-head">
          <span>
            <h2>API keys</h2>
            <p>Bring your own key and that provider bills you directly – its usage no longer counts toward your plan.</p>
          </span>
          {form !== "key" && (
            <Button
              ref={opener("key")}
              size="sm"
              variant="secondary"
              icon={<Icon icon={Add01Icon} size={15} />}
              disabled={loading}
              onClick={() => setForm("key")}
            >
              Add key
            </Button>
          )}
        </header>
        {loading ? (
          <SkeletonEmpty label="Loading API keys" title={80} text={300} action={80} />
        ) : keys.length === 0 && form !== "key" ? (
          <EmptyState
            icon={Key02Icon}
            title="No API keys"
            text="Usage runs on your plan until you add a provider's key."
            action={
              <Button variant="secondary" size="sm" icon={<Icon icon={Add01Icon} size={15} />} onClick={() => setForm("key")}>
                Add key
              </Button>
            }
          />
        ) : (
          <section className="ui-sg-card" aria-label="API keys">
            {keys.map((key) => {
              const provider = providers.find((p) => p.id === key.provider);
              return (
                <div key={key.provider} className="ui-sg-row ui-ss-domain">
                  <span className="ui-ss-domain__name">
                    <span className="ui-ss-tile ui-sm-logo" aria-hidden="true">
                      {provider?.logo}
                    </span>
                    <b title={provider?.name}>{provider?.name}</b>
                    <code className="ui-ss-range">{key.masked}</code>
                  </span>
                  <span className="ui-sg-control">
                    <span className="ui-sm-added">{key.added}</span>
                    <button
                      type="button"
                      className="ui-as-icon-btn ui-ss-remove"
                      aria-label={`Remove ${provider?.name} key`}
                      onClick={(e) => {
                        focusAfterRemove(e.currentTarget);
                        const next = keys.filter((k) => k !== key);
                        setKeys(next);
                        save({ keys: next }, `${provider?.name} key removed`);
                      }}
                    >
                      <Icon icon={Cancel01Icon} size={14} />
                    </button>
                  </span>
                </div>
              );
            })}
            {form === "key" && (
              <form className="ui-sg-row ui-ss-add ui-ss-rise" onSubmit={addKey} onKeyDown={(e) => e.key === "Escape" && closeForm()}>
                <TextField
                  className="ui-sg-field"
                  inputClassName="ui-sm-keyfield"
                  value={draft.key}
                  placeholder="sk-ant-… or sk-…"
                  aria-label="API key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  autoFocus
                  onChange={(e) => setDraft((d) => ({ ...d, key: e.target.value }))}
                />
                <span className="ui-sg-control">
                  <Button size="sm" variant="secondary" type="button" onClick={closeForm}>
                    Cancel
                  </Button>
                  <Button size="sm" type="submit" disabled={!draft.key.trim()}>
                    Save key
                  </Button>
                </span>
              </form>
            )}
          </section>
        )}
      </div>
      {toast}
    </SettingsShell>
  );
}

export type ModelPickOption = { id: string; name: string; logo?: ReactNode; icon?: HugeIcon };

/** A default-model Select: provider marks before the names; disabled with a placeholder when nothing is on */
export function ModelPick({
  label,
  value,
  options,
  empty,
  onChange,
}: {
  label: string;
  value: string;
  options: ModelPickOption[];
  empty?: string;
  onChange: (id: string) => void;
}) {
  return (
    <Select
      className="ui-sm-pick"
      aria-label={label}
      value={options.some((option) => option.id === value) ? value : null}
      placeholder={empty ?? "None"}
      disabled={!options.length}
      options={options.map((option) => ({
        value: option.id,
        label: option.name,
        icon: option.logo ? <span className="ui-sm-mark">{option.logo}</span> : <Icon icon={option.icon ?? SparklesIcon} size={16} />,
      }))}
      onChange={onChange}
    />
  );
}

const wheelModels = (models: ModelRef[]): WheelModel[] =>
  models.flatMap((model) => {
    const brand = defaultModels.find((m) => m.name === wheelBrand[model.provider.id]);
    return brand ? [{ ...brand, name: model.name }] : [];
  });

/** “How Auto works” under the chat model, with a Model Wheel of the chat models Auto picks from */
export function AutoExplainer({ models, loading }: { models: ModelRef[]; loading?: boolean }) {
  /* The wheel only restarts when the set of models changes, not on every render */
  const ids = models.map((model) => model.id).join();
  const [wheel, setWheel] = useState(() => ({ ids, models: wheelModels(models) }));
  if (wheel.ids !== ids) setWheel({ ids, models: wheelModels(models) });
  return (
    <div className="ui-sm-auto ui-ss-rise">
      <div className="ui-sm-auto__text">
        <b>How Auto works</b>
        <p>
          Auto picks the model and how long it thinks for each message – the strongest one for hard questions, a fast one
          for quick replies.
        </p>
        <ul>
          <li>
            <Icon icon={Tick02Icon} size={14} />
            The best answer for what it costs
          </li>
          <li>
            <Icon icon={Tick02Icon} size={14} />
            Only models you&apos;ve turned on, hosted in the EU first
          </li>
        </ul>
      </div>
      {loading ? (
        <div className="ui-sm-wheel ui-sm-skel-wheel" data-skel="">
          <Skeleton width="56%" height={8} />
          <Skeleton width="100%" height={44} radius={10} />
          <Skeleton width="56%" height={8} />
        </div>
      ) : (
        wheel.models.length > 0 && (
          <div className="ui-sm-wheel">
            <ModelWheel
              models={wheel.models}
              hold={1800}
              label="The chat models Auto can pick from, turning one after another into the middle"
            />
          </div>
        )
      )}
    </div>
  );
}
