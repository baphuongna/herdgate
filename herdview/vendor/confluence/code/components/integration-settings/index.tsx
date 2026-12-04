"use client";
/* Integration Settings – rebuilt from the upstream Clean preview DOM/CSS. */

import {
  useId,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type IntegrationValues = {
  enabled?: boolean;
  siteUrl?: string;
  timeZone?: string;
  apiKey?: string;
};

export type IntegrationSettingsProps = {
  name?: string;
  logo?: ReactNode;
  count?: number;
  meta?: string;
  defaultValues?: Partial<IntegrationValues>;
  siteHint?: string;
  timeZones?: string[];
  onGenerateKey?: () => string | Promise<string>;
  onSave?: (values: IntegrationValues) => void | Promise<void>;
  onToggle?: (enabled: boolean) => void;
  className?: string;
};

const DEFAULT_ZONES = [
  "(GMT +01:00) Berlin",
  "(GMT +00:00) London",
  "(GMT -05:00) New York",
  "(GMT +05:30) Bengaluru",
  "(GMT +09:00) Tokyo",
];

const KEY_GLYPH = (
  <svg className="ui-isc__glyph-solid" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M10.5 1.5a4 4 0 0 0-3.86 5.05L1.8 11.4a1 1 0 0 0-.3.7v1.9a.5.5 0 0 0 .5.5h1.9a.5.5 0 0 0 .5-.5V13h1v-1h1v-1l.95-.95A4 4 0 1 0 10.5 1.5Zm1 4a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
  </svg>
);

function Glyph({ d }: { d: string }) {
  return (
    <svg className="ui-isc__glyph" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function IntegrationSettings({
  name = "Shopify store",
  logo = "S",
  count = 128,
  meta = "Connected on March 4, 2026 at 09:12",
  defaultValues,
  siteHint = "Your store's primary domain from Settings › Domains",
  timeZones = DEFAULT_ZONES,
  onGenerateKey,
  onSave,
  onToggle,
  className,
}: IntegrationSettingsProps) {
  const uid = `_${useId().replace(/[^a-zA-Z0-9_]/g, "")}_`;
  const siteId = `${uid}site`;
  const hintId = `${uid}hint`;
  const tzId = `${uid}tz`;

  const initial: IntegrationValues = {
    enabled: defaultValues?.enabled ?? true,
    siteUrl: defaultValues?.siteUrl ?? "lumen-studio.com",
    timeZone: defaultValues?.timeZone ?? timeZones[0],
    apiKey: defaultValues?.apiKey ?? "",
  };
  const [values, setValues] = useState<IntegrationValues>(initial);
  const [saved, setSaved] = useState<IntegrationValues>(initial);
  const [zonesOpen, setZonesOpen] = useState(false);
  const [zoneQuery, setZoneQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [freshKey, setFreshKey] = useState(false);

  const enabled = values.enabled !== false;
  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  const valid = !values.siteUrl || /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(values.siteUrl);

  const patch = (part: Partial<IntegrationValues>) => setValues((v) => ({ ...v, ...part }));

  const toggle = () => {
    const next = !enabled;
    patch({ enabled: next });
    onToggle?.(next);
  };

  const generate = async () => {
    setBusy(true);
    try {
      const key = (await onGenerateKey?.()) ?? `sk_live_${Math.random().toString(36).slice(2, 12)}`;
      patch({ apiKey: key });
      setFreshKey(true);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!valid) return;
    await onSave?.(values);
    setSaved(values);
    setFreshKey(false);
  };

  const discard = () => {
    setValues(saved);
    setFreshKey(false);
  };

  const onKeys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      setZonesOpen(false);
      setZoneQuery("");
    }
  };

  const visibleZones = timeZones.filter((z) => z.toLowerCase().includes(zoneQuery.toLowerCase()));

  return (
    <section
      className={["ui-isc", className].filter(Boolean).join(" ")}
      aria-label={`${name} settings`}
      onKeyDown={onKeys}
    >
      <style href="ui-integration-settings-clean" precedence="default">{CSS}</style>
      <header className="ui-isc__head">
        <span className="ui-isc__logo" aria-hidden="true">{logo}</span>
        <span className="ui-isc__who">
          <span className="ui-isc__name">
            <span className="ui-isc__name-text" dir="auto" title={name}>{name}</span>
            {count != null && <span className="ui-isc__count">{count}</span>}
          </span>
          <span className="ui-isc__meta" dir="auto" title={enabled ? meta : "Paused – no requests are sent"}>
            {enabled ? meta : "Paused – no requests are sent"}
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={`${name} sync`}
          className="ui-isc__switch"
          onClick={toggle}
        >
          <span />
        </button>
      </header>

      <div className="ui-isc__fold" data-open={enabled || undefined}>
        <div className="ui-isc__fold-inner">
          <div className="ui-isc__section">
            <span className="ui-isc__label">API key</span>
            {values.apiKey ? (
              <>
                <div className="ui-isc__key" data-new={freshKey || undefined}>
                  <code title={values.apiKey}>{values.apiKey}</code>
                  <button type="button" className="ui-isc__mini" aria-label="Copy API key" onClick={() => navigator.clipboard?.writeText(values.apiKey ?? "")}>
                    <Glyph d="M6 11V3.5M3.5 6 6 3.5 8.5 6M9 8v6.5M11.5 11 9 13.5 6.5 11" />
                  </button>
                  <button type="button" className="ui-isc__regen" disabled={busy} onClick={generate}>
                    {busy ? <span className="ui-isc__spinner" /> : "Regenerate"}
                  </button>
                </div>
                {freshKey && <p className="ui-isc__note">Copy this key now – it will not be shown again</p>}
              </>
            ) : (
              <button type="button" className="ui-isc__generate" disabled={busy} onClick={generate}>
                <span>{busy ? "Generating…" : "Generate a new API key"}</span>
                {KEY_GLYPH}
              </button>
            )}
          </div>

          <div className="ui-isc__section">
            <label className="ui-isc__label" htmlFor={siteId}>Site address</label>
            <div className="ui-isc__field" data-invalid={!valid || undefined}>
              <span className="ui-isc__prefix">https://</span>
              <input
                id={siteId}
                placeholder="yourstore.com"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!valid}
                aria-describedby={hintId}
                value={(values.siteUrl ?? "").replace(/^https?:\/\//, "")}
                onChange={(e) => patch({ siteUrl: e.target.value })}
              />
              {valid && (
                <span className="ui-isc__ok" aria-hidden="true">
                  <Glyph d="m3.5 8.5 3 3 6-7" />
                </span>
              )}
            </div>
            <p className="ui-isc__hint" dir="auto" id={hintId} data-error={!valid || undefined}>
              {valid ? siteHint : "Enter a valid domain, e.g. lumen-studio.com"}
            </p>
          </div>

          <div className="ui-isc__section">
            <span className="ui-isc__label" id={tzId}>Time zone</span>
            <div className="ui-isc__zone">
              <button
                type="button"
                className="ui-isc__field ui-isc__zone-btn"
                aria-haspopup="listbox"
                aria-expanded={zonesOpen}
                aria-labelledby={tzId}
                onClick={() => setZonesOpen((o) => !o)}
              >
                <span className="ui-isc__zone-value" dir="auto" title={values.timeZone}>{values.timeZone}</span>
                <Glyph d="M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM8 4.5V8l2.5 1.5" />
              </button>
              {zonesOpen && (
                <div className="ui-isc__menu" role="listbox" aria-label="Time zones">
                  <div className="ui-isc__menu-search">
                    <Glyph d="M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM10.5 10.5 14 14" />
                    <input
                      placeholder="Search time zones"
                      value={zoneQuery}
                      aria-label="Search time zones"
                      onChange={(e) => setZoneQuery(e.target.value)}
                    />
                  </div>
                  <div className="ui-isc__menu-list">
                    {visibleZones.map((zone) => (
                      <button
                        key={zone}
                        type="button"
                        role="option"
                        aria-selected={zone === values.timeZone}
                        className="ui-isc__option"
                        onClick={() => { patch({ timeZone: zone }); setZonesOpen(false); setZoneQuery(""); }}
                      >
                        <span>{zone}</span>
                        {zone === values.timeZone && <Glyph d="m3.5 8.5 3 3 6-7" />}
                      </button>
                    ))}
                    {!visibleZones.length && <p className="ui-isc__menu-empty">No time zones found.</p>}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ui-isc__save" data-open={dirty || undefined} inert={!dirty}>
            <div className="ui-isc__save-inner">
              <span className="ui-isc__save-text">Unsaved changes</span>
              <div className="ui-isc__save-actions">
                <button type="button" className="ui-isc__btn" onClick={discard}>Discard</button>
                <button type="button" className="ui-isc__btn ui-isc__btn--primary" disabled={!valid} onClick={save}>Save</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Alias kept for the catalog, which imports this preview by its demo name. */
export const IntegrationSettingsDemo = IntegrationSettings;
export default IntegrationSettings;

const CSS = `
.ui-isc { --ui-isc-card: #ffffff; --ui-isc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88)); --ui-isc-strong: var(--aui-ink, #000000); --ui-isc-text: var(--aui-muted, rgba(0, 0, 0, 0.61)); --ui-isc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45)); --ui-isc-faint: var(--aui-placeholder, rgba(0, 0, 0, 0.27)); --ui-isc-icon: var(--aui-muted, rgba(0, 0, 0, 0.447)); --ui-isc-line: var(--aui-border, rgba(0, 0, 0, 0.06)); --ui-isc-fill: rgba(0, 0, 0, 0.06); --ui-isc-fill-strong: rgba(0, 0, 0, 0.1); --ui-isc-wash: var(--aui-subtle, rgba(0, 0, 0, 0.03)); --ui-isc-accent: rgba(0, 96, 226, 0.765); --ui-isc-ok: var(--aui-success, #1e8a4f); --ui-isc-ok-soft: color-mix(in srgb, var(--aui-green, #5fc88a) 8%, transparent); --ui-isc-danger: var(--aui-red, #f04438); --ui-isc-danger-soft: color-mix(in srgb, var(--aui-red, #f04438) 8%, transparent); --ui-isc-solid: var(--aui-primary, rgba(0, 0, 0, 0.88)); --ui-isc-solid-hover: rgba(0, 0, 0, 0.8); --ui-isc-on-solid: var(--aui-on-primary, #fcfcfc); --ui-isc-switch-off: rgba(0, 0, 0, 0.12); --ui-isc-shine: rgba(255, 255, 255, 0.82); --ui-isc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05); --ui-isc-shadow-hover: 0 0 0 0.5px var(--aui-border-strong, rgba(0, 0, 0, 0.12)), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05); --ui-isc-shadow-pop: var(--aui-shadow-popover, 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.05)); --ui-isc-focus: var(--aui-focus, rgba(0, 96, 226, 0.7)); --ui-isc-ease: var(--aui-ease, cubic-bezier(0.22, 1, 0.36, 1)); box-sizing: border-box; container-type: inline-size; width: 100%; max-width: 560px; border-radius: var(--aui-radius-lg, 10px); background: var(--aui-surface, var(--ui-isc-card)); box-shadow: var(--aui-shadow-card, var(--ui-isc-shadow)); font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif); font-size: 13px; line-height: 20px; font-weight: 400; color: var(--ui-isc-ink); -webkit-font-smoothing: antialiased; }
.ui-isc *, .ui-isc ::before, .ui-isc ::after { box-sizing: border-box; }
:where(.ui-isc) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
:where(.ui-isc) svg { display: block; flex: 0 0 auto; }
.ui-isc button:focus-visible { outline: 2px solid var(--ui-isc-focus); outline-offset: 2px; }
.ui-isc__head { display: flex; align-items: center; gap: 12px; padding: 16px; }
.ui-isc__logo { display: grid; place-items: center; flex: 0 0 auto; width: 40px; height: 40px; border-radius: 8px; background: var(--ui-isc-card); box-shadow: var(--ui-isc-shadow); }
.ui-isc__logo { overflow: hidden; }
.ui-isc__logo svg { width: 22px; height: 22px; }
.ui-isc__logo img { display: block; width: 22px; height: 22px; object-fit: contain; }
.ui-isc__initial { font-size: 15px; font-weight: 600; color: var(--ui-isc-text); }
.ui-isc__who { display: grid; flex: 1 1 0%; min-width: 0; }
.ui-isc__name { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 15px; line-height: 24px; font-weight: 500; color: var(--ui-isc-strong); }
.ui-isc__name-text { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ui-isc__count { flex: 0 0 auto; padding: 0 5px; border-radius: var(--aui-radius-sm, 5px); background: var(--aui-subtle, var(--ui-isc-fill)); font-size: 11px; line-height: 16px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--ui-isc-text); }
.ui-isc__meta { overflow: hidden; font-size: 12px; line-height: 16px; white-space: nowrap; text-overflow: ellipsis; color: var(--ui-isc-muted); }
.ui-isc__switch { position: relative; flex: 0 0 auto; width: 28px; height: 16px; border-radius: 8px; transition: background-color 220ms; background: var(--ui-isc-switch-off) !important; }
.ui-isc__switch[aria-checked="true"] { background: var(--ui-isc-accent) !important; }
.ui-isc__switch span { position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #ffffff; box-shadow: var(--ui-isc-shadow); transition: transform 280ms var(--ui-isc-ease); }
.ui-isc__switch[aria-checked="true"] span { transform: translateX(12px); }
.ui-isc__switch::after { content: ""; position: absolute; inset: -8px -6px; }
.ui-isc__fold { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 420ms var(--ui-isc-ease), opacity 260ms ease; }
.ui-isc__fold[data-open] { grid-template-rows: 1fr; opacity: 1; }
.ui-isc__fold-inner { min-width: 0; min-height: 0; overflow: hidden; }
.ui-isc__fold[data-open] .ui-isc__fold-inner { overflow: visible; }
.ui-isc__section { padding: 14px 16px 16px; border-top: 0.5px solid var(--ui-isc-line); }
.ui-isc__label { display: block; margin: 0 0 6px; font-size: 13px; line-height: 20px; font-weight: 500; color: var(--ui-isc-ink); }
.ui-isc__generate { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; height: 32px; border-radius: calc(var(--aui-radius, 7px) + 1px); box-shadow: inset 0 0 0 0.5px var(--ui-isc-line); text-align: left; transition: background-color 160ms, color 160ms; padding: 0 8px 0 10px !important; background: var(--ui-isc-wash) !important; color: var(--ui-isc-text) !important; }
.ui-isc__generate svg { color: var(--ui-isc-icon); transition: color 160ms; }
.ui-isc__generate:hover:not(:disabled) { background: var(--ui-isc-fill) !important; color: var(--ui-isc-ink) !important; }
.ui-isc__generate:hover:not(:disabled) svg { color: var(--ui-isc-ink); }
.ui-isc__generate:disabled { cursor: progress; }
.ui-isc__key { display: flex; align-items: center; gap: 2px; height: 36px; padding: 0 4px 0 10px; border-radius: calc(var(--aui-radius, 7px) + 1px); background: var(--aui-surface, var(--ui-isc-card)); box-shadow: var(--aui-shadow-card, var(--ui-isc-shadow)); transition: background-color 240ms; animation: ui-isc-in 320ms var(--ui-isc-ease); }
.ui-isc__key[data-new] { background: var(--ui-isc-ok-soft); box-shadow: none; }
.ui-isc__key code { flex: 1 1 0%; min-width: 0; overflow: hidden; font-family: var(--aui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 12px; line-height: 16px; white-space: nowrap; text-overflow: ellipsis; color: var(--ui-isc-ink); }
.ui-isc__mini { display: grid; place-items: center; flex: 0 0 auto; width: 28px; height: 28px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); transition: background-color 140ms, color 140ms; color: var(--ui-isc-icon) !important; }
.ui-isc__mini:hover { background: var(--ui-isc-wash) !important; color: var(--ui-isc-ink) !important; }
.ui-isc__key[data-new] .ui-isc__mini:hover { background: var(--ui-isc-fill) !important; }
.ui-isc__regen { display: grid; place-items: center; flex: 0 0 auto; min-width: 88px; height: 28px; margin-left: 2px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); box-shadow: var(--ui-isc-shadow); font-size: 13px; font-weight: 500; transition: box-shadow 140ms; padding: 0 10px !important; background: var(--aui-surface, var(--ui-isc-card)) !important; color: var(--ui-isc-strong) !important; }
.ui-isc__regen:hover:not(:disabled) { box-shadow: var(--ui-isc-shadow-hover); }
.ui-isc__regen:disabled { cursor: progress; }
.ui-isc__note { margin: 6px 0 0; font-size: 12px; line-height: 16px; color: var(--ui-isc-ok); animation: ui-isc-in 240ms var(--ui-isc-ease); }
.ui-isc__spinner { width: 14px; height: 14px; border: 2px solid transparent; border-top-color: var(--ui-isc-ink); border-radius: 50%; animation: 700ms linear 0s infinite normal none running ui-isc-spin; }
.ui-isc__field { display: flex; align-items: center; gap: 2px; width: 100%; height: 32px; padding: 0 8px 0 10px; border-radius: calc(var(--aui-radius, 7px) + 1px); background: var(--aui-surface, var(--ui-isc-card)); box-shadow: var(--aui-shadow-card, var(--ui-isc-shadow)); transition: box-shadow 160ms, background-color 160ms; }
.ui-isc__field:hover { box-shadow: var(--ui-isc-shadow-hover); }
.ui-isc__field:focus-within { outline: none; box-shadow: var(--ui-isc-shadow-hover); }
.ui-isc__field[data-invalid] { background: var(--ui-isc-danger-soft); box-shadow: none; }
.ui-isc__field[data-invalid]:focus-within { box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--aui-red, #f04438) 35%, transparent); }
.ui-isc__prefix { flex: 0 0 auto; color: var(--ui-isc-faint); }
.ui-isc__field input { flex: 1 1 0%; min-width: 0; height: 100%; margin: 0; padding: 0; border: 0; outline: none; background: transparent; font: inherit; color: var(--ui-isc-ink); }
.ui-isc__field input::placeholder { color: var(--ui-isc-faint); }
.ui-isc__ok { display: grid; flex: 0 0 auto; color: var(--ui-isc-ok); animation: ui-isc-in 240ms var(--ui-isc-ease); }
.ui-isc__hint { overflow-wrap: anywhere; margin: 6px 0 0; font-size: 12px; line-height: 16px; color: var(--ui-isc-muted); }
.ui-isc__hint[data-error] { color: var(--ui-isc-danger); }
.ui-isc__zone { position: relative; }
.ui-isc__zone-btn { justify-content: space-between; gap: 8px; text-align: left; padding: 0 8px 0 10px !important; background: var(--aui-surface, var(--ui-isc-card)) !important; color: var(--ui-isc-ink) !important; }
.ui-isc__zone-btn:focus-visible { outline-offset: 2px; }
.ui-isc__zone-value { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ui-isc__zone-btn svg { color: var(--ui-isc-icon); }
.ui-isc__menu { position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 10; padding: 4px; border-radius: var(--aui-radius-lg, 10px); background: var(--aui-overlay, var(--ui-isc-card)); box-shadow: var(--ui-isc-shadow-pop); transform-origin: center top; animation: ui-isc-drop 200ms var(--ui-isc-ease); }
.ui-isc__menu-search { display: flex; align-items: center; gap: 8px; height: 32px; margin: 0 0 4px; padding: 0 8px; border-bottom: 0.5px solid var(--ui-isc-line); color: var(--ui-isc-icon); }
.ui-isc__menu-search input { flex: 1 1 0%; min-width: 0; height: 100%; margin: 0; padding: 0; border: 0; outline: none; background: transparent; font: inherit; color: var(--ui-isc-ink); }
.ui-isc__menu-search input::placeholder { color: var(--ui-isc-faint); }
.ui-isc__menu-list { display: grid; gap: 1px; max-height: 200px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.ui-isc__option { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 32px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); background: transparent; text-align: left; transition: background-color 90ms ease-out; padding: 0 8px !important; color: var(--ui-isc-ink) !important; }
.ui-isc__option:hover { background: var(--aui-subtle, var(--ui-isc-fill)) !important; }
.ui-isc__option svg { color: var(--ui-isc-accent); animation: ui-isc-pop 260ms var(--ui-isc-ease); }
.ui-isc__menu-empty { margin: 0; padding: 10px 8px; text-align: center; color: var(--ui-isc-muted); }
.ui-isc__save { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 0fr; transition: grid-template-rows 360ms var(--ui-isc-ease); }
.ui-isc__save[data-open] { grid-template-rows: 1fr; }
.ui-isc__save-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 0; overflow: hidden; padding: 0 12px 0 16px; border-top: 0.5px solid var(--ui-isc-line); color: var(--ui-isc-text); }
.ui-isc__save[data-open] .ui-isc__save-inner { padding-top: 10px; padding-bottom: 10px; }
.ui-isc__save-text { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ui-isc__save-actions { display: flex; flex: 0 0 auto; gap: 6px; }
.ui-isc__btn { height: 28px; border-radius: calc(var(--aui-radius, 7px) - 1px); box-shadow: var(--ui-isc-shadow); font-size: 13px; font-weight: 500; transition: box-shadow 140ms, background-color 140ms; padding: 0 10px !important; background: var(--aui-surface, var(--ui-isc-card)) !important; color: var(--ui-isc-strong) !important; }
.ui-isc__btn:hover:not(:disabled) { box-shadow: var(--ui-isc-shadow-hover); }
.ui-isc__btn--primary { min-width: 56px; box-shadow: none; background: var(--ui-isc-solid) !important; color: var(--ui-isc-on-solid) !important; }
.ui-isc__btn--primary:hover:not(:disabled) { box-shadow: none; background: var(--ui-isc-solid-hover) !important; }
.ui-isc__btn--primary:disabled { opacity: 0.4; cursor: default; }
.ui-isc__shimmer { position: relative; display: inline-block; }
.ui-isc__shimmer::after { content: attr(data-text) / ""; position: absolute; inset: 0; white-space: nowrap; color: transparent; background: linear-gradient(90deg, transparent, var(--ui-isc-shine), transparent) 0 0 / 200% 100% no-repeat; -webkit-background-clip: text; background-clip: text; animation: 1.4s linear 0s infinite normal none running ui-isc-sweep; pointer-events: none; }
@container (max-width: 400px) {
  .ui-isc__head { gap: 10px; padding: 14px 14px 14px 12px; }
  .ui-isc__logo { width: 36px; height: 36px; }
  .ui-isc__logo svg { width: 20px; height: 20px; }
  .ui-isc__section { padding: 12px 12px 14px; }
  .ui-isc__regen { min-width: 0; }
  .ui-isc__save-inner { padding: 0 10px 0 12px; }
}
.ui-isc input:not([type="checkbox"]):not([type="radio"]):focus-visible, .ui-isc textarea:focus-visible, .ui-isc [contenteditable]:focus-visible { outline: none; }
@media (hover: none) and (pointer: coarse) {
  .ui-isc__field, .ui-isc__generate { height: 40px; }
  .ui-isc__field input, .ui-isc__menu-search input { font-size: 16px; }
  .ui-isc__key { height: 44px; }
  .ui-isc__mini { width: 36px; height: 36px; }
  .ui-isc__regen, .ui-isc__btn { height: 36px; }
  .ui-isc__menu-search { height: 40px; }
  .ui-isc__option { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .ui-isc *, .ui-isc ::before, .ui-isc ::after { animation: auto ease 0s 1 normal none running none !important; transition: none !important; }
}
:where(.dark, [data-theme="dark"]) .ui-isc { --ui-isc-card: #1c1c1e; --ui-isc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9)); --ui-isc-strong: var(--aui-ink, #ffffff); --ui-isc-text: var(--aui-muted, rgba(255, 255, 255, 0.62)); --ui-isc-muted: var(--aui-muted, rgba(255, 255, 255, 0.46)); --ui-isc-faint: var(--aui-placeholder, rgba(255, 255, 255, 0.3)); --ui-isc-icon: var(--aui-muted, rgba(255, 255, 255, 0.5)); --ui-isc-line: var(--aui-border, rgba(255, 255, 255, 0.08)); --ui-isc-fill: rgba(255, 255, 255, 0.08); --ui-isc-fill-strong: rgba(255, 255, 255, 0.13); --ui-isc-wash: var(--aui-subtle, rgba(255, 255, 255, 0.04)); --ui-isc-accent: var(--aui-blue, #4fb0fe); --ui-isc-ok: var(--aui-green, #5fc88a); --ui-isc-ok-soft: color-mix(in srgb, var(--aui-green, #7dcf9f) 14%, transparent); --ui-isc-danger: var(--aui-red, #ff6b5f); --ui-isc-danger-soft: color-mix(in srgb, var(--aui-red, #ff6b5f) 14%, transparent); --ui-isc-solid: var(--aui-primary, rgba(255, 255, 255, 0.9)); --ui-isc-solid-hover: rgba(255, 255, 255, 0.82); --ui-isc-on-solid: var(--aui-on-primary, #161618); --ui-isc-switch-off: rgba(255, 255, 255, 0.16); --ui-isc-shine: #ffffff; --ui-isc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4); --ui-isc-shadow-hover: 0 0 0 0.5px var(--aui-border-strong, rgba(255, 255, 255, 0.16)), 0 1px 2px 0 rgba(0, 0, 0, 0.4); --ui-isc-shadow-pop: var(--aui-shadow-popover, 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 28px -10px rgba(0, 0, 0, 0.6)); --ui-isc-focus: var(--aui-focus, rgba(77, 141, 255, 0.8)); }
:where(.dark, [data-theme="dark"]) .ui-isc__switch span { background: #f4f4f5; box-shadow: rgba(0, 0, 0, 0.4) 0 1px 2px; }
:where(.dark, [data-theme="dark"]) .ui-isc__menu { background: var(--aui-overlay, #232326); }
@keyframes ui-isc-in { 0% { opacity: 0; transform: translateY(2px); } }
@keyframes ui-isc-drop { 0% { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes ui-isc-pop { 0% { opacity: 0; transform: scale(0.5); } }
@keyframes ui-isc-spin { 100% { transform: rotate(360deg); } }
@keyframes ui-isc-sweep { 0% { background-position: 100% 0; } 100% { background-position: 0% 0; } }
`;
