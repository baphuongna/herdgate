"use client";
/* Integration Picker – rebuilt from the upstream Clean preview DOM/CSS. */

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type Integration = {
  id: string;
  name: string;
  domain?: string;
  category?: string;
  description?: string;
  features?: string[];
  icon?: ReactNode;
  color?: string;
  connected?: boolean;
  tone?: "brand" | "light" | "ink";
};

export type IntegrationPickerProps = {
  integrations?: Integration[];
  appName?: string;
  appIcon?: ReactNode;
  defaultSelected?: string;
  onToggle?: (id: string, connected: boolean) => void;
  onExplore?: (id: string) => void;
  onBack?: () => void;
  onClose?: () => void;
  labels?: {
    title?: string;
    search?: string;
    explore?: string;
    connect?: string;
    disconnect?: string;
  };
  action?: "explore" | "connect";
  className?: string;
};

const DEFAULT_INTEGRATIONS: Integration[] = [
  { id: "linear", name: "Linear", category: "Project management", domain: "linear.app", description: "Turn requests from chat into issues and keep their status in sync both ways.", features: ["Create issues from any message", "Two-way status sync", "Link issues to customers"], icon: "L", tone: "brand", color: "#5E6AD2", connected: true },
  { id: "notion", name: "Notion", category: "Docs & wiki", domain: "notion.so", description: "Find and cite your team's docs right inside the chat.", features: ["Search pages", "Cite live docs"], icon: "N", tone: "light", connected: true },
  { id: "stripe", name: "Stripe", category: "Payments", domain: "stripe.com", description: "Look up charges, refunds and subscriptions without leaving the conversation.", features: ["Look up payments", "Issue refunds"], icon: "S", tone: "brand", color: "#635BFF", connected: true },
  { id: "figma", name: "Figma", category: "Design", domain: "figma.com", description: "Bring frames and tokens into your answers.", icon: "F", tone: "light" },
  { id: "hubspot", name: "HubSpot", category: "CRM", domain: "hubspot.com", description: "Keep customer context close to every answer.", icon: "H", tone: "brand", color: "#FF7A59" },
  { id: "shopify", name: "Shopify", category: "Commerce", domain: "shopify.com", description: "Answer questions from orders and inventory.", icon: "S", tone: "brand", color: "#95BF47" },
  { id: "airtable", name: "Airtable", category: "Databases", domain: "airtable.com", description: "Read and write records in your bases.", icon: "A", tone: "light" },
  { id: "webflow", name: "Webflow", category: "Website", domain: "webflow.com", description: "Publish and edit site content.", icon: "W", tone: "brand", color: "#146EF5" },
  { id: "vercel", name: "Vercel", category: "Developer tools", domain: "vercel.com", description: "Inspect deployments and previews.", icon: "▲", tone: "ink" },
  { id: "clickup", name: "ClickUp", category: "Project management", domain: "clickup.com", description: "Create and update tasks.", icon: "C", tone: "light" },
];

const MARK_APP =
  "M106.447 67.3367C106.447 69.7104 104.523 71.6348 102.149 71.6348H75.928C73.5542 71.6348 71.6299 73.5591 71.6299 75.9329V102.16C71.6299 104.534 69.7056 106.458 67.3318 106.458H35.8198C35.8185 106.458 35.8174 106.459 35.8174 106.46C35.8174 106.462 35.8163 106.463 35.8149 106.463H4.29811C1.92433 106.463 0 104.539 0 102.165V39.1262C0 36.7525 1.92433 34.8281 4.29811 34.8281H30.5193C32.8931 34.8281 34.8174 32.9038 34.8174 30.53V4.29812C34.8174 1.92433 36.7417 0 39.1155 0H102.149C104.523 0 106.447 1.92433 106.447 4.29811V67.3367ZM35.8174 66.3425C35.8174 68.7163 37.7417 70.6406 40.1155 70.6406H66.3318C68.7056 70.6406 70.6299 68.7163 70.6299 66.3425V40.1155C70.6299 37.7417 68.7056 35.8174 66.3318 35.8174H40.1155C37.7417 35.8174 35.8174 37.7417 35.8174 40.1155V66.3425Z";

function toneOf(item: Integration): "brand" | "light" | "ink" {
  return item.tone ?? (item.color ? "brand" : "light");
}

function Logo({ item }: { item: Integration }) {
  return (
    <span
      className="ui-ipc__logo"
      data-tone={toneOf(item)}
      style={item.color ? ({ "--ui-ipc-brand": item.color } as CSSProperties) : undefined}
    >
      {item.icon ?? item.name.slice(0, 1)}
    </span>
  );
}

export function IntegrationPicker({
  integrations = DEFAULT_INTEGRATIONS,
  appName = "affectUI",
  appIcon,
  defaultSelected,
  onToggle,
  onExplore,
  onBack,
  onClose,
  labels,
  action = "explore",
  className,
}: IntegrationPickerProps) {
  const rawId = useId().replace(/[^a-zA-Z0-9_]/g, "");
  const baseId = `ui-ipc_${rawId.replace(/([a-zA-Z])(\d)/g, "$1_$2")}_`;
  const listId = `${baseId}list`;
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(defaultSelected ?? integrations[0]?.id ?? "");
  const [connected, setConnected] = useState<string[]>(
    integrations.filter((i) => i.connected).map((i) => i.id),
  );
  const [pill, setPill] = useState<CSSProperties>({
    transform: "translateY(30px)",
    height: 44,
  });
  const [swapped, setSwapped] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const text = {
    title: labels?.title ?? "Integrations",
    search: labels?.search ?? "Search integrations",
    explore: labels?.explore ?? "Explore integration",
    connect: labels?.connect ?? "Connect",
    disconnect: labels?.disconnect ?? "Disconnect",
  };

  const list = integrations.filter((i) =>
    `${i.name} ${i.category ?? ""}`.toLowerCase().includes(query.toLowerCase()),
  );
  const groups = [
    { label: "Connected", items: list.filter((i) => connected.includes(i.id)) },
    { label: "Available", items: list.filter((i) => !connected.includes(i.id)) },
  ];
  const active = integrations.find((i) => i.id === selected) ?? list[0];
  const isConnected = active ? connected.includes(active.id) : false;

  useEffect(() => {
    const el = itemRefs.current[selected];
    if (el) setPill({ transform: `translateY(${el.offsetTop}px)`, height: el.offsetHeight });
  }, [selected, query]);

  useEffect(() => {
    if (!swapped) return;
    const t = window.setTimeout(() => setSwapped(false), 440);
    return () => window.clearTimeout(t);
  }, [swapped]);

  const toggle = (id: string) => {
    const next = connected.includes(id)
      ? connected.filter((x) => x !== id)
      : [...connected, id];
    setConnected(next);
    onToggle?.(id, next.includes(id));
  };

  const pick = (id: string) => {
    if (id === selected) return;
    setSelected(id);
    setSwapped(true);
  };

  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (query) setQuery("");
      else onClose?.();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const ids = groups.flatMap((g) => g.items.map((i) => i.id));
      const at = ids.indexOf(selected);
      const next = event.key === "ArrowDown"
        ? ids[Math.min(ids.length - 1, at + 1)]
        : ids[Math.max(0, at - 1)];
      if (next) pick(next);
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      if (action === "connect") toggle(active.id);
      else onExplore?.(active.id);
    } else if (event.key === "ArrowLeft" && !query) {
      event.preventDefault();
      onBack?.();
    }
  };

  return (
    <div
      className={["ui-ipc", className].filter(Boolean).join(" ")}
      data-on={isConnected || undefined}
      data-swapped={swapped || undefined}
      onKeyDown={onKeys}
    >
      <style href="ui-integration-picker-clean" precedence="default">{CSS}</style>
      <div className="ui-ipc__card">
        <div className="ui-ipc__top">
          <button type="button" className="ui-ipc__back" aria-label="Back" onClick={onBack}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
          </button>
          <label className="ui-ipc__search">
            <span className="ui-ipc__crumb">{text.title}</span>
            <input
              value={query}
              placeholder={text.search}
              aria-label={text.search}
              aria-controls={listId}
              aria-activedescendant={active ? `${baseId}${active.id}` : undefined}
              role="combobox"
              aria-expanded="true"
              onChange={(e) => setQuery(e.target.value)}
            />
            <kbd className="ui-ipc__kbd">⌘/</kbd>
          </label>
        </div>

        <div className="ui-ipc__body">
          <div id={listId} className="ui-ipc__list" role="listbox" aria-label={text.title} ref={listRef}>
            <span className="ui-ipc__pill" aria-hidden="true" style={pill} />
            {groups.map((group) => group.items.length > 0 && (
              <div key={group.label} role="group" aria-label={group.label} className="ui-ipc__group">
                <span className="ui-ipc__label">{group.label}</span>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    id={`${baseId}${item.id}`}
                    data-id={item.id}
                    type="button"
                    role="option"
                    aria-selected={item.id === selected}
                    className="ui-ipc__item"
                    tabIndex={-1}
                    ref={(el) => { itemRefs.current[item.id] = el; }}
                    onClick={() => pick(item.id)}
                  >
                    <Logo item={item} />
                    <span className="ui-ipc__name">
                      <b dir="auto" title={item.name}>{item.name}</b>
                      <small dir="auto" title={item.category}>{item.category}</small>
                    </span>
                  </button>
                ))}
              </div>
            ))}
            {!list.length && <p className="ui-ipc__empty">No integrations found.</p>}
          </div>

          <section className="ui-ipc__detail" aria-live="polite">
            {active ? (
              <>
                <div className="ui-ipc__art" aria-hidden="true">
                  <span className="ui-ipc__rings"><i /><i /><i /><i /></span>
                  <span className="ui-ipc__tile ui-ipc__tile--app">
                    {appIcon ?? <svg viewBox="0 0 107 107" className="ui-ipc__mark" fill="currentColor"><path d={MARK_APP} /></svg>}
                  </span>
                  <span className="ui-ipc__link">
                    <svg viewBox="0 0 16 16"><path d="M2.5 6h10.5M10.5 3.5 13 6l-2.5 2.5M13.5 10H3M5.5 7.5 3 10l2.5 2.5" /></svg>
                  </span>
                  <span
                    className="ui-ipc__tile ui-ipc__tile--brand"
                    data-tone={toneOf(active)}
                    style={active.color ? ({ "--ui-ipc-brand": active.color } as CSSProperties) : undefined}
                  >
                    {active.icon ?? active.name.slice(0, 1)}
                  </span>
                </div>
                <div className="ui-ipc__info">
                  <div className="ui-ipc__title">
                    <div>
                      <h3 dir="auto" title={`${appName} + ${active.name}`}>{appName} + {active.name}</h3>
                      <span className="ui-ipc__domain">
                        <span className="ui-ipc__host">{active.domain}</span>
                        {isConnected && <span className="ui-ipc__state">Connected</span>}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isConnected}
                      aria-label={`${isConnected ? text.disconnect : text.connect} ${active.name}`}
                      className="ui-ipc__switch"
                      onClick={() => toggle(active.id)}
                    />
                  </div>
                  {active.description && <p className="ui-ipc__desc" dir="auto" title={active.description}>{active.description}</p>}
                  {active.features && (
                    <ul className="ui-ipc__features">
                      {active.features.map((feature) => (
                        <li key={feature} dir="auto">
                          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    className="ui-ipc__explore"
                    onClick={() => (action === "connect" ? toggle(active.id) : onExplore?.(active.id))}
                  >
                    {action === "connect" ? (isConnected ? text.disconnect : text.connect) : text.explore}
                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 4 10.5 8l-4 4" /></svg>
                  </button>
                </div>
              </>
            ) : (
              <p className="ui-ipc__empty ui-ipc__empty--detail">No integration selected.</p>
            )}
          </section>
        </div>

        <footer className="ui-ipc__foot">
          <span className="ui-ipc__count"><i aria-hidden="true" />{connected.length} of {integrations.length} connected</span>
          <span className="ui-ipc__hints" aria-hidden="true">
            <kbd>↑</kbd><kbd>↓</kbd><span>to move</span><kbd>↵</kbd><span>to switch</span>
          </span>
        </footer>
      </div>
    </div>
  );
}

/** Alias used by the catalog. */
export const IntegrationPickerDemo = IntegrationPicker;

const CSS = `
.ui-ipc { --ui-ipc-card: var(--aui-surface, #ffffff); --ui-ipc-strong: var(--aui-ink, #000000); --ui-ipc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88)); --ui-ipc-text: var(--aui-muted, rgba(0, 0, 0, 0.61)); --ui-ipc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45)); --ui-ipc-faint: var(--aui-placeholder, rgba(0, 0, 0, 0.27)); --ui-ipc-icon: var(--aui-muted, rgba(0, 0, 0, 0.447)); --ui-ipc-line: var(--aui-border, rgba(0, 0, 0, 0.06)); --ui-ipc-line-strong: var(--aui-border-strong, rgba(0, 0, 0, 0.1)); --ui-ipc-wash: var(--aui-subtle, rgba(0, 0, 0, 0.03)); --ui-ipc-soft: var(--aui-subtle, rgba(0, 0, 0, 0.015)); --ui-ipc-fill: var(--aui-subtle, rgba(0, 0, 0, 0.06)); --ui-ipc-light: #ffffff; --ui-ipc-light-ring: rgba(0, 0, 0, 0.1); --ui-ipc-ink-tile: #000000; --ui-ipc-ink-mark: #ffffff; --ui-ipc-app: #000000; --ui-ipc-app-ink: #ffffff; --ui-ipc-app-ring: rgba(255, 255, 255, 0.1); --ui-ipc-tile-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05), 0 8px 16px -8px rgba(0, 0, 0, 0.18); --ui-ipc-ring: rgba(0, 0, 0, 0.06); --ui-ipc-accent: rgba(0, 96, 226, 0.765); --ui-ipc-focus: var(--aui-focus, rgba(0, 96, 226, 0.7)); --ui-ipc-switch-off: rgba(0, 0, 0, 0.1); --ui-ipc-ok: var(--aui-success, #1e8a4f); --ui-ipc-ok-fill: color-mix(in srgb, var(--aui-green, #5fc88a) 8%, transparent); --ui-ipc-shadow: 0 0 0 0.5px var(--aui-border, rgba(0, 0, 0, 0.06)), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05); --ui-ipc-ease: var(--aui-ease, cubic-bezier(0.22, 1, 0.36, 1)); box-sizing: border-box; container-type: inline-size; display: grid; width: 100%; max-width: 660px; font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif); font-size: 13px; line-height: 20px; font-weight: 400; color: var(--ui-ipc-ink); -webkit-font-smoothing: antialiased; }
.ui-ipc *, .ui-ipc ::before, .ui-ipc ::after { box-sizing: border-box; }
:where(.ui-ipc) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
:where(.ui-ipc) svg { display: block; flex: 0 0 auto; }
.ui-ipc button:focus-visible { outline: 2px solid var(--ui-ipc-focus); outline-offset: 2px; }
.ui-ipc__card { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; min-height: 0; overflow: hidden; border-radius: var(--aui-radius-lg, 10px); background: var(--ui-ipc-card); box-shadow: var(--aui-shadow-card, var(--ui-ipc-shadow)); }
.ui-ipc__top { display: flex; align-items: center; gap: 6px; height: 48px; padding: 0 12px 0 10px; border-bottom: 0.5px solid var(--ui-ipc-line); }
.ui-ipc__back { display: grid; place-items: center; flex: 0 0 auto; width: 28px; height: 28px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); color: var(--ui-ipc-icon); transition: background-color 140ms, color 140ms; }
.ui-ipc__back:hover { background: var(--ui-ipc-wash); color: var(--ui-ipc-ink); }
.ui-ipc__back svg, .ui-ipc__lens { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; }
.ui-ipc__lens { margin: 0 4px 0 6px; color: var(--ui-ipc-icon); }
.ui-ipc__search { display: flex; flex: 1 1 0%; align-items: center; gap: 8px; min-width: 0; height: 100%; cursor: text; }
.ui-ipc__crumb { flex: 0 0 auto; padding: 2px 6px; border-radius: var(--aui-radius-sm, 5px); background: var(--ui-ipc-fill); font-size: 12px; font-weight: 500; line-height: 16px; color: var(--ui-ipc-text); }
.ui-ipc__search input { flex: 1 1 0%; min-width: 0; height: 20px; padding: 0; border: 0; background: transparent; font-style: inherit; font-variant: inherit; font-weight: inherit; font-stretch: inherit; font-family: inherit; font-optical-sizing: inherit; font-size-adjust: inherit; font-kerning: inherit; font-feature-settings: inherit; font-variation-settings: inherit; font-language-override: inherit; font-size: 13px; line-height: 20px; color: var(--ui-ipc-ink); caret-color: var(--ui-ipc-accent); outline: none; }
.ui-ipc__search input::placeholder { color: var(--ui-ipc-faint); }
.ui-ipc__search input:focus-visible { outline: none; }
.ui-ipc kbd { display: inline-grid; place-items: center; flex: 0 0 auto; min-width: 20px; height: 20px; padding: 0 5px; border-radius: var(--aui-radius-sm, 5px); box-shadow: inset 0 0 0 0.5px var(--ui-ipc-line-strong); font-family: inherit; font-size: 11px; font-weight: 500; line-height: 16px; color: var(--ui-ipc-muted); }
.ui-ipc__body { display: grid; grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr); height: 356px; min-height: 0; }
.ui-ipc__list { position: relative; min-height: 0; padding: 0 4px 4px; overflow-y: auto; border-right: 0.5px solid var(--ui-ipc-line); scrollbar-width: thin; }
.ui-ipc__group { display: flex; flex-direction: column; }
.ui-ipc__label { padding: 10px 8px 4px; font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--ui-ipc-muted); }
.ui-ipc__pill { position: absolute; top: 0; left: 4px; right: 4px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); background: var(--ui-ipc-fill); transition: transform 90ms ease-out, height 90ms ease-out; }
.ui-ipc__item { position: relative; display: flex; flex: 0 0 auto; align-items: center; gap: 10px; height: 44px; padding: 0 8px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); text-align: left; transition: background-color 140ms; }
.ui-ipc__item:not([aria-selected="true"]):hover { background: var(--ui-ipc-wash); }
.ui-ipc__name { display: grid; min-width: 0; }
.ui-ipc__name b { overflow: hidden; text-align: start; font-weight: 400; line-height: 20px; color: var(--ui-ipc-ink); white-space: nowrap; text-overflow: ellipsis; }
.ui-ipc__name small { overflow: hidden; text-align: start; font-size: 12px; line-height: 16px; color: var(--ui-ipc-muted); white-space: nowrap; text-overflow: ellipsis; }
.ui-ipc__logo { display: grid; place-items: center; flex: 0 0 auto; width: 24px; height: 24px; border-radius: 6px; box-shadow: 0 0 0 0.5px var(--ui-ipc-mark-ring), 0 1px 1px -1px rgba(0, 0, 0, 0.1); }
:is(.ui-ipc__logo, .ui-ipc__tile--brand)[data-tone="brand"] { --ui-ipc-mark-ring: rgba(0, 0, 0, 0.06); background: var(--ui-ipc-brand); color: #ffffff; }
:is(.ui-ipc__logo, .ui-ipc__tile--brand)[data-tone="light"] { --ui-ipc-mark-ring: var(--ui-ipc-light-ring); background: var(--ui-ipc-light); color: var(--ui-ipc-strong); }
:is(.ui-ipc__logo, .ui-ipc__tile--brand)[data-tone="ink"] { --ui-ipc-mark-ring: rgba(0, 0, 0, 0.06); background: var(--ui-ipc-ink-tile); color: var(--ui-ipc-ink-mark); }
.ui-ipc__logo svg { width: 13px; height: 13px; }
:is(.ui-ipc__logo, .ui-ipc__tile) > img { width: 100%; height: 100%; border-radius: inherit; object-fit: contain; }
.ui-ipc__letter { font-size: 12px; font-weight: 600; line-height: 1; }
.ui-ipc__tile .ui-ipc__letter { font-size: 18px; }
.ui-ipc__empty { margin: 0; padding: 14px 8px; overflow-wrap: anywhere; font-size: 13px; color: var(--ui-ipc-muted); }
.ui-ipc__empty b { font-weight: 500; color: var(--ui-ipc-ink); }
.ui-ipc__empty--detail { display: grid; place-items: center; height: 100%; }
.ui-ipc__detail { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
.ui-ipc__art { position: relative; display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 16px; height: 104px; overflow: hidden; margin: 8px 8px 0; border-radius: calc(var(--aui-radius-lg, 10px) - 2px); background: var(--ui-ipc-soft); box-shadow: inset 0 0 0 0.5px var(--ui-ipc-line); }
.ui-ipc__rings { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; }
.ui-ipc__rings i { position: absolute; width: calc(90px + var(--n, 0) * 56px); aspect-ratio: 1 / 1; border-radius: 50%; box-shadow: inset 0 0 0 0.5px var(--ui-ipc-ring); }
.ui-ipc__rings i:nth-child(2) { --n: 1; }
.ui-ipc__rings i:nth-child(3) { --n: 2; }
.ui-ipc__rings i:nth-child(4) { opacity: 0; box-shadow: inset 0 0 0 0.5px var(--ui-ipc-accent); }
.ui-ipc[data-on] .ui-ipc__rings i:nth-child(4) { animation: ui-ipc-spread 2.8s var(--ui-ipc-ease) infinite; }
.ui-ipc[data-paused] .ui-ipc__rings i { animation-play-state: paused; }
.ui-ipc__tile { position: relative; z-index: 1; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 10px; box-shadow: 0 0 0 0.5px var(--ui-ipc-mark-ring), var(--ui-ipc-tile-shadow); }
.ui-ipc__tile svg { width: 20px; height: 20px; }
.ui-ipc__tile--app { background: var(--ui-ipc-app); box-shadow: inset 0 0 0 0.5px var(--ui-ipc-app-ring), var(--ui-ipc-tile-shadow); color: var(--ui-ipc-app-ink); }
.ui-ipc__tile--app .ui-ipc__mark { width: 18px; height: 18px; }
.ui-ipc[data-swapped] .ui-ipc__tile--brand { animation: ui-ipc-swap 420ms var(--ui-ipc-ease); }
.ui-ipc__link { position: relative; z-index: 1; display: grid; place-items: center; width: 28px; height: 28px; color: var(--ui-ipc-faint); transition: color 300ms ease, transform 500ms var(--ui-ipc-ease); }
.ui-ipc__link svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; }
.ui-ipc[data-on] .ui-ipc__link { color: var(--ui-ipc-accent); transform: rotate(180deg); }
.ui-ipc__info { display: flex; flex: 1 1 0%; flex-direction: column; min-height: 0; overflow: hidden auto; scrollbar-width: thin; padding: 12px 16px 16px; }
.ui-ipc[data-swapped] .ui-ipc__info { animation: ui-ipc-in 360ms var(--ui-ipc-ease); }
.ui-ipc__title { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.ui-ipc__title > div { display: grid; min-width: 0; }
.ui-ipc__title h3 { display: -webkit-box; margin: 0; overflow: hidden; font-size: 15px; font-weight: 500; line-height: 24px; color: var(--ui-ipc-strong); text-align: start; overflow-wrap: anywhere; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.ui-ipc__domain { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 12px; line-height: 16px; color: var(--ui-ipc-muted); }
.ui-ipc__host { min-width: 0; overflow-wrap: anywhere; }
.ui-ipc__state { flex: 0 0 auto; padding: 0 5px; border-radius: var(--aui-radius-sm, 5px); background: var(--ui-ipc-ok-fill); font-size: 11px; font-weight: 500; line-height: 16px; color: var(--ui-ipc-ok); animation: ui-ipc-in 260ms var(--ui-ipc-ease); }
.ui-ipc__desc { display: -webkit-box; flex: 0 0 auto; margin: 8px 0 0; overflow: hidden; font-size: 13px; line-height: 20px; color: var(--ui-ipc-text); text-align: start; overflow-wrap: anywhere; white-space: pre-line; -webkit-line-clamp: 4; -webkit-box-orient: vertical; }
.ui-ipc__features { display: grid; gap: 2px; margin: 10px 0 0; padding: 0; list-style: none; }
.ui-ipc__features li { display: flex; align-items: flex-start; gap: 8px; min-width: 0; font-size: 13px; line-height: 20px; color: var(--ui-ipc-text); }
.ui-ipc__features li > span { min-width: 0; text-align: start; overflow-wrap: anywhere; }
.ui-ipc__features svg { margin-top: 2px; width: 16px; height: 16px; fill: none; stroke: var(--ui-ipc-icon); stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; }
.ui-ipc__switch { position: relative; flex: 0 0 auto; width: 32px; height: 18px; margin-top: 3px; border-radius: 6px; background: var(--ui-ipc-switch-off); transition: background-color 220ms; }
.ui-ipc__switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 4px; background: #ffffff; box-shadow: rgba(0, 0, 0, 0.06) 0 0 0 0.5px, rgba(0, 0, 0, 0.18) 0 1px 2px; transition: transform 260ms var(--ui-ipc-ease); }
.ui-ipc__switch[aria-checked="true"] { background: var(--ui-ipc-accent); }
.ui-ipc__switch[aria-checked="true"]::after { transform: translateX(14px); }
.ui-ipc__explore { display: inline-flex; align-items: center; align-self: flex-start; gap: 4px; height: 28px; margin-top: auto; padding: 0 6px 0 10px; border-radius: calc(var(--aui-radius, 7px) - 1px); background: var(--ui-ipc-card); box-shadow: var(--ui-ipc-shadow); font-size: 13px; font-weight: 500; line-height: 20px; color: var(--ui-ipc-strong); transition: background-color 140ms; }
.ui-ipc__info > :nth-last-child(2) { margin-bottom: 16px; }
.ui-ipc__explore svg { width: 16px; height: 16px; fill: none; stroke: var(--ui-ipc-icon); stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; transition: transform 200ms var(--ui-ipc-ease); }
.ui-ipc__explore:hover { background: linear-gradient(var(--ui-ipc-wash), var(--ui-ipc-wash)), var(--ui-ipc-card); }
.ui-ipc__explore:hover svg { transform: translateX(2px); }
.ui-ipc__explore[data-primary] { background: var(--aui-primary, #000000); box-shadow: none; color: var(--aui-on-primary, #ffffff); }
.ui-ipc__explore[data-primary]:hover { background: var(--aui-primary, #000000); box-shadow: none; filter: brightness(1.2); }
:where(.dark, [data-theme="dark"]) .ui-ipc__explore[data-primary] { background: var(--aui-primary, #ffffff); color: var(--aui-on-primary, #000000); }
.ui-ipc__foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 40px; padding: 0 12px; border-top: 0.5px solid var(--ui-ipc-line); font-size: 12px; line-height: 16px; color: var(--ui-ipc-muted); }
.ui-ipc__count { display: inline-flex; align-items: center; gap: 8px; min-width: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ui-ipc__count i { width: 6px; height: 6px; border-radius: 2px; background: var(--ui-ipc-ok); }
.ui-ipc__hints { display: inline-flex; align-items: center; gap: 2px; white-space: nowrap; }
.ui-ipc__hints span { margin: 0 8px 0 4px; }
.ui-ipc__hints span:last-child { margin-right: 0; }
@container (max-width: 560px) {
  .ui-ipc__body { grid-template-columns: minmax(0, 1fr); height: auto; }
  .ui-ipc__list { max-height: 196px; border-right: 0; border-bottom: 0.5px solid var(--ui-ipc-line); }
  .ui-ipc__art { height: 88px; }
  .ui-ipc__detail { overflow: visible; }
  .ui-ipc__info > :nth-last-child(2) { margin-bottom: 14px; }
  .ui-ipc__hints { display: none; }
}
@container (max-width: 400px) {
  .ui-ipc__features { display: none; }
  .ui-ipc .ui-ipc__kbd { display: none; }
}
@media (hover: none) and (pointer: coarse) {
  .ui-ipc__top { height: 52px; }
  .ui-ipc__back { width: 32px; height: 32px; }
  .ui-ipc__item { height: 48px; }
  .ui-ipc__explore { height: 32px; }
}
@media (prefers-reduced-motion: reduce) {
  .ui-ipc *, .ui-ipc ::before, .ui-ipc ::after { animation: auto ease 0s 1 normal none running none !important; transition: none !important; }
}
:where(.dark, [data-theme="dark"]) .ui-ipc { --ui-ipc-card: var(--aui-surface, #1c1c1e); --ui-ipc-strong: var(--aui-ink, #ffffff); --ui-ipc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9)); --ui-ipc-text: var(--aui-muted, rgba(255, 255, 255, 0.62)); --ui-ipc-muted: var(--aui-muted, rgba(255, 255, 255, 0.46)); --ui-ipc-faint: var(--aui-placeholder, rgba(255, 255, 255, 0.3)); --ui-ipc-icon: var(--aui-muted, rgba(255, 255, 255, 0.5)); --ui-ipc-line: var(--aui-border, rgba(255, 255, 255, 0.08)); --ui-ipc-line-strong: var(--aui-border-strong, rgba(255, 255, 255, 0.12)); --ui-ipc-wash: var(--aui-subtle, rgba(255, 255, 255, 0.04)); --ui-ipc-soft: var(--aui-subtle, rgba(255, 255, 255, 0.02)); --ui-ipc-fill: var(--aui-subtle, rgba(255, 255, 255, 0.08)); --ui-ipc-light: #2a2a2d; --ui-ipc-light-ring: rgba(255, 255, 255, 0.12); --ui-ipc-ink-tile: #f4f4f5; --ui-ipc-ink-mark: #111113; --ui-ipc-app: #000000; --ui-ipc-app-ink: #ffffff; --ui-ipc-app-ring: rgba(255, 255, 255, 0.14); --ui-ipc-tile-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.4), 0 10px 16px -8px rgba(0, 0, 0, 0.6); --ui-ipc-ring: rgba(255, 255, 255, 0.07); --ui-ipc-accent: var(--aui-blue, #4fb0fe); --ui-ipc-focus: var(--aui-focus, rgba(77, 141, 255, 0.8)); --ui-ipc-switch-off: rgba(255, 255, 255, 0.14); --ui-ipc-ok: var(--aui-green, #5fc88a); --ui-ipc-ok-fill: color-mix(in srgb, var(--aui-green, #7dcf9f) 14%, transparent); --ui-ipc-shadow: 0 0 0 0.5px var(--aui-border, rgba(255, 255, 255, 0.1)), 0 1px 2px 0 rgba(0, 0, 0, 0.4); }
@keyframes ui-ipc-spread { 0% { opacity: 0.5; transform: scale(0.9); } 100% { opacity: 0; transform: scale(2.6); } }
@keyframes ui-ipc-swap { 0% { opacity: 0; transform: translateY(6px) scale(0.92); filter: blur(4px); } 100% { opacity: 1; transform: none; filter: none; } }
@keyframes ui-ipc-in { 0% { opacity: 0; transform: translateY(4px); } 100% { opacity: 1; transform: none; } }
`;
