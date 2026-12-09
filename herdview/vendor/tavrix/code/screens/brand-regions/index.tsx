/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { DropdownMenuItem } from "../../components/dropdown-menu";
import {
  AppShell,
  EmptyState,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  rovingKey,
  useToast,
  type AppShellProps,
  type HugeIcon,
} from "../app-shell";
import { aiSearchNav, aiSearchWorkspace, aiSearchWorkspaceMeta } from "../prompt-explorer/ai-search";
import { RegionFlag } from "./flag";
import {
  AiChatIcon,
  ArrowDown01Icon,
  ArrowUpRight01Icon,
  Globe02Icon,
  GridTableIcon,
  Layers01Icon,
  Location01Icon,
  MoreHorizontalIcon,
  Settings02Icon,
  Tag01Icon,
  Target02Icon,
} from "./icons";
import { MAP, MAP_H, MAP_W } from "./map";

/*
 * AI Search / Regions – how often a brand shows up in AI answers, country by country: a world map shaded by the
 * chosen measure (visibility, share of voice or positive sentiment) next to the countries ranked by it. Hovering a
 * country or a row highlights both and shows a tooltip on the map; clicking a row zooms to its continent (again
 * for the whole world). The period (7d · 15d · 30d · Custom) and the Tags / Topics / Platforms filters rescale the
 * sample numbers; Chart config picks the map area and turns the shading off. `loading` shows a pulsing map and
 * skeleton rows, `empty` an empty map and list.
 */

export type RegionMeasure = "visibility" | "sov" | "sentiment";

export type Region = {
  /** ISO 3166 numeric code – the country's outline on the map */
  id: string;
  name: string;
  /** Two-letter code of the flag */
  flag?: string;
  /** Percentages */
  visibility: number;
  sov: number;
  sentiment: number;
  /** Change on the period before, in percentage points */
  change: Record<RegionMeasure, number>;
};

export type BrandRegionsTab = "Visibility" | "Sentiment" | "Topics" | "Platforms" | "Regions" | "Shopping" | "Citations";

export type BrandRegionsScreenProps = Omit<AppShellProps, "children"> & {
  /** The brand – the page title */
  brand?: string;
  regions?: Region[];
  /** Number of answers counted, shown on the answers button */
  answers?: number;
  /** The day the tooltip shows */
  date?: Date;
  defaultTab?: BrandRegionsTab;
  /** A tab was picked (this screen only shows Regions; the others announce themselves with a toast) */
  onTab?: (tab: BrandRegionsTab) => void;
  /** The answers button; without it a toast says where the answers open */
  onAnswers?: () => void;
  /** A pulsing map and skeleton rows */
  loading?: boolean;
  /** No answers yet: an empty map and list */
  empty?: boolean;
};

const TABS: BrandRegionsTab[] = ["Visibility", "Sentiment", "Topics", "Platforms", "Regions", "Shopping", "Citations"];

type PeriodId = "7d" | "15d" | "30d" | "custom";
const PERIODS: { id: PeriodId; label: string; factor: number }[] = [
  { id: "7d", label: "7d", factor: 1 },
  { id: "15d", label: "15d", factor: 0.94 },
  { id: "30d", label: "30d", factor: 0.88 },
  { id: "custom", label: "Custom", factor: 0.9 },
];

const MEASURES: { id: RegionMeasure; label: string; long: string }[] = [
  { id: "visibility", label: "Visibility", long: "Visibility" },
  { id: "sov", label: "Share of Voice", long: "Share of voice" },
  { id: "sentiment", label: "Sentiment", long: "Positive sentiment" },
];
const measureOf = (id: RegionMeasure) => MEASURES.find((m) => m.id === id) ?? MEASURES[0];

const region = (
  id: string,
  name: string,
  flag: string,
  visibility: number,
  sov: number,
  sentiment: number,
  dVisibility: number,
  dSov: number,
  dSentiment: number,
): Region => ({ id, name, flag, visibility, sov, sentiment, change: { visibility: dVisibility, sov: dSov, sentiment: dSentiment } });

/** Upstream's sample: sixteen countries */
export const sampleRegions: Region[] = [
  region("840", "United States", "us", 52.1, 44.9, 72.3, 14.5, 6.2, 3.1),
  region("032", "Argentina", "ar", 35.5, 28.4, 66, 15.1, 4.8, -1.2),
  region("484", "Mexico", "mx", 64.1, 51.2, 70.4, 11, 7.9, 2.4),
  region("156", "China", "cn", 19.5, 12.3, 58.1, 10, 2.1, -3.4),
  region("356", "India", "in", 18.3, 14.7, 69.2, 10.1, 3.6, 4),
  region("724", "Spain", "es", 17.2, 15.1, 63.8, 10.3, -1.4, 1.1),
  region("276", "Germany", "de", 15.5, 18.6, 61.5, 11.4, 2.7, -0.6),
  region("144", "Sri Lanka", "lk", 12.1, 8.2, 64.9, 10, 1.9, 2.2),
  region("764", "Thailand", "th", 12.1, 9.4, 67.3, 12, 2.4, 1.8),
  region("076", "Brazil", "br", 11.8, 10.6, 62.7, 10.2, 3.3, -2.1),
  region("756", "Switzerland", "ch", 11.7, 13.2, 71.6, 11.4, 1.2, 0.9),
  region("826", "United Kingdom", "gb", 11.5, 16.8, 65.4, 10.9, -2.6, 1.5),
  region("250", "France", "fr", 9.8, 11.4, 59.9, 6.1, 1.7, -1.8),
  region("392", "Japan", "jp", 8.6, 7.9, 68.8, 4.4, 0.8, 2.9),
  region("124", "Canada", "ca", 8.1, 9.7, 73.1, 3.9, 1.1, 0.4),
  region("036", "Australia", "au", 7.4, 8.8, 70.2, -1.3, 0.6, 1.2),
];

/** "52.1%" */
const pct = (v: number) => (Number.isFinite(v) ? `${v.toFixed(1)}%` : "–");
/** "+14.5%" / "−1.3%" / "0.0%" */
const delta = (v: number) =>
  Number.isFinite(v) ? (Math.abs(v) < 0.05 ? "0.0%" : `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`) : "–";
const positive = (v: number) => (Number.isFinite(v) ? Math.max(0, v) : 0);
/** "5.6k" – values that round to 1000 move up to "1k" (upstream showed "1000") */
const compact = (v: number) =>
  Number.isFinite(v)
    ? v >= 999950
      ? `${+(v / 1e6).toFixed(1)}M`
      : v >= 999.5
        ? `${+(v / 1e3).toFixed(1)}k`
        : `${Math.round(v)}`
    : "–";
const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

type AreaId = "world" | "americas" | "europe" | "asia";
/** viewBox [x, y, w, h] of each map area */
const AREAS: Record<Exclude<AreaId, "world">, [number, number, number, number]> = {
  americas: [130, 15, 313, 431],
  europe: [435, 17, 182, 104],
  asia: [634, 54, 286, 237],
};
const AREA_OPTIONS: { id: AreaId; label: string }[] = [
  { id: "world", label: "World" },
  { id: "americas", label: "Americas" },
  { id: "europe", label: "Europe" },
  { id: "asia", label: "Asia" },
];
const viewBoxOf = (area: AreaId): [number, number, number, number] => (area === "world" ? [0, 0, MAP_W, MAP_H] : AREAS[area]);
/** The continent a country's label point falls in – where a click on its row zooms */
const areaOf = (id: string): AreaId => {
  const country = MAP.find((c) => c[0] === id);
  if (!country) return "world";
  const [, x, y] = country;
  return x < 440 ? "americas" : x < 620 && y < 140 ? "europe" : x > 630 ? "asia" : "world";
};

type FilterOption = { label: string; icon: HugeIcon };
const TAG_OPTIONS: FilterOption[] = [
  { label: "Branded", icon: Tag01Icon },
  { label: "Competitors", icon: Target02Icon },
  { label: "Pricing", icon: Tag01Icon },
];
const TOPIC_OPTIONS: FilterOption[] = [
  { label: "AI visibility", icon: GridTableIcon },
  { label: "SEO tools", icon: GridTableIcon },
  { label: "Content", icon: GridTableIcon },
];
const PLATFORM_OPTIONS: FilterOption[] = [
  { label: "ChatGPT", icon: AiChatIcon },
  { label: "Perplexity", icon: AiChatIcon },
  { label: "Gemini", icon: AiChatIcon },
  { label: "Claude", icon: AiChatIcon },
];

const SKELETON_WIDTHS = [120, 96, 84, 110, 72, 90, 104, 80];

/** ↑ ↓ Home End move focus (and the single tab stop) between the list's rows */
function listKey(event: KeyboardEvent<HTMLUListElement>) {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!step && event.key !== "Home" && event.key !== "End") return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button.ui-br-row")];
  const at = rows.indexOf(document.activeElement as HTMLButtonElement);
  const next =
    event.key === "Home"
      ? rows[0]
      : event.key === "End"
        ? rows[rows.length - 1]
        : rows[Math.max(0, Math.min(rows.length - 1, at + step))];
  if (!next) return;
  event.preventDefault();
  rows.forEach((row) => (row.tabIndex = row === next ? 0 : -1));
  next.focus();
}

export function BrandRegionsScreen({
  workspace = aiSearchWorkspace,
  brand = "Brand",
  regions = sampleRegions,
  answers = 5600,
  date,
  defaultTab = "Regions",
  onTab,
  onAnswers,
  loading = false,
  empty = false,
  ...shell
}: BrandRegionsScreenProps) {
  const [tab, setTab] = useState<BrandRegionsTab>(defaultTab);
  const [period, setPeriod] = useState<PeriodId>("7d");
  const [measure, setMeasure] = useState<RegionMeasure>("visibility");
  const [area, setArea] = useState<AreaId>("world");
  const [shade, setShade] = useState(true);
  const [hovered, setHovered] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [toast, showToast] = useToast();
  const day = dayFormat.format(date ?? new Date(2026, 10, 23));

  /* The sample rescaled by the period and by every active filter (−4% each) */
  const shown = useMemo(() => {
    if (empty) return [];
    const factor =
      (PERIODS.find((p) => p.id === period)?.factor ?? 1) * (1 - 0.04 * (tags.length + topics.length + platforms.length));
    return regions.map((r) => ({
      ...r,
      visibility: r.visibility * factor,
      sov: r.sov * factor,
      sentiment: Math.min(100, r.sentiment * (0.5 + factor / 2)),
    }));
  }, [regions, period, tags, topics, platforms, empty]);
  const ranked = useMemo(() => [...shown].sort((a, b) => positive(b[measure]) - positive(a[measure])), [shown, measure]);
  const byId = useMemo(() => new Map(shown.map((r) => [r.id, r])), [shown]);
  const max = Math.max(1, ...shown.map((r) => positive(r[measure])));
  const long = measureOf(measure).long;

  /* The tooltip sits on the hovered country's label point, as a share of the visible area */
  const active = hovered ? byId.get(hovered) : undefined;
  const view = viewBoxOf(area);
  const point = active ? MAP.find((c) => c[0] === active.id) : undefined;
  const inView =
    point && point[1] >= view[0] && point[1] <= view[0] + view[2] && point[2] >= view[1] && point[2] <= view[1] + view[3];
  const tip =
    point && inView
      ? {
          x: ((point[1] - view[0]) / view[2]) * 100,
          y: ((point[2] - view[1]) / view[3]) * 100,
          left: (point[1] - view[0]) / view[2] > 0.55,
        }
      : null;

  const pickTab = (next: BrandRegionsTab) => {
    setTab(next);
    onTab?.(next);
    if (next !== "Regions") showToast(`${next} opens here – this screen shows Regions`);
  };

  const filter = (label: string, icon: HugeIcon, options: FilterOption[], value: string[], set: (value: string[]) => void) => {
    const items: DropdownMenuItem[] = [
      ...options.map((o) => ({
        label: o.label,
        icon: o.icon,
        checked: value.includes(o.label),
        onSelect: () => set(value.includes(o.label) ? value.filter((v) => v !== o.label) : [...value, o.label]),
      })),
      ...(value.length ? [{ label: "Clear", icon: Settings02Icon, divider: true, onSelect: () => set([]) }] : []),
    ];
    return (
      <ShellMenu
        align="end"
        title={label}
        items={items}
        trigger={({ open, toggle }) => (
          <button
            type="button"
            className="ui-br-btn"
            aria-haspopup="menu"
            aria-expanded={open}
            data-on={value.length ? "" : undefined}
            onClick={toggle}
          >
            <Icon icon={icon} size={15} />
            <span>{label}</span>
            {value.length > 0 && <span className="ui-br-btn__count">{value.length}</span>}
            <Icon icon={ArrowDown01Icon} size={12} />
          </button>
        )}
      />
    );
  };

  const configItems: DropdownMenuItem[] = [
    ...AREA_OPTIONS.map((o) => ({
      label: o.label,
      icon: o.id === "world" ? Globe02Icon : Location01Icon,
      checked: area === o.id,
      onSelect: () => setArea(o.id),
    })),
    {
      label: shade ? "Shading on" : "Shading off",
      description: shade ? "Deeper blue for higher values" : "Countries with data in one tone",
      icon: Layers01Icon,
      checked: shade,
      divider: true,
      onSelect: () => setShade((on) => !on),
    },
  ];

  return (
    <AppShell
      active="Answer Engine Insights"
      nav={aiSearchNav}
      groups={[]}
      workspace={workspace}
      workspaceMeta={aiSearchWorkspaceMeta}
      {...shell}
    >
      <div className="ui-br">
        <header className="ui-br-head">
          <h1 className="ui-br-title">{brand}</h1>
          <div className="ui-br-tabsrow">
            <div
              className="ui-br-tabs"
              role="tablist"
              aria-label={`${brand} insights`}
              onKeyDown={(e) => rovingKey(e, TABS, tab, pickTab)}
            >
              {TABS.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  tabIndex={tab === t ? 0 : -1}
                  onClick={() => pickTab(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="ui-br-tabsrow__end">
              <ShellMenu
                align="end"
                items={[
                  { label: "Export CSV", icon: Layers01Icon, onSelect: () => showToast("regions.csv downloaded") },
                  { label: "Copy link", icon: ArrowUpRight01Icon, onSelect: () => showToast("Link copied") },
                  {
                    label: "Report settings",
                    icon: Settings02Icon,
                    divider: true,
                    onSelect: () => showToast("Report settings open here"),
                  },
                ]}
                trigger={({ open, toggle }) => (
                  <button
                    type="button"
                    className="ui-br-icon"
                    aria-label="More"
                    aria-haspopup="menu"
                    aria-expanded={open}
                    onClick={toggle}
                  >
                    <Icon icon={MoreHorizontalIcon} size={16} />
                  </button>
                )}
              />
              <button
                type="button"
                className="ui-br-btn"
                onClick={() => (onAnswers ? onAnswers() : showToast("The answers open here"))}
              >
                <span className="ui-br-num">{loading ? "–" : compact(answers)}</span> answers
                <Icon icon={ArrowUpRight01Icon} size={14} />
              </button>
            </div>
          </div>
        </header>

        <div className="ui-br-bar">
          <div
            className="ui-br-seg"
            role="radiogroup"
            aria-label="Period"
            onKeyDown={(e) => rovingKey(e, PERIODS.map((p) => p.id), period, setPeriod)}
          >
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={period === p.id}
                tabIndex={period === p.id ? 0 : -1}
                onClick={() => setPeriod(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="ui-br-filters">
            {filter("Tags", Tag01Icon, TAG_OPTIONS, tags, setTags)}
            {filter("Topics", GridTableIcon, TOPIC_OPTIONS, topics, setTopics)}
            {filter("Platforms", Layers01Icon, PLATFORM_OPTIONS, platforms, setPlatforms)}
          </div>
        </div>

        <section className="ui-br-card" aria-label="Regions">
          <div className="ui-br-map" data-shade={shade || undefined} data-zoom={area !== "world" || undefined}>
            <div className="ui-br-map__bar">
              <ShellMenu
                items={configItems}
                title="Chart config"
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-br-btn" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
                    Chart config
                    <Icon icon={ArrowDown01Icon} size={12} />
                  </button>
                )}
              />
            </div>
            {loading ? (
              <Loading label="Loading the map" className="ui-br-map__stage">
                <svg className="ui-br-svg" viewBox={view.join(" ")} aria-hidden="true">
                  {MAP.map(([id, , , d]) => (
                    <path key={id} d={d} className="ui-br-land" data-skel="" />
                  ))}
                </svg>
              </Loading>
            ) : (
              <div className="ui-br-map__stage" onPointerLeave={() => setHovered(null)}>
                <svg className="ui-br-svg" viewBox={view.join(" ")} role="img" aria-label={`World map, ${long.toLowerCase()} by country`}>
                  {MAP.map(([id, , , d]) => {
                    const r = byId.get(id);
                    return r ? (
                      <path
                        key={id}
                        d={d}
                        className="ui-br-land"
                        data-data=""
                        data-on={hovered === id || undefined}
                        data-dim={(hovered && hovered !== id) || undefined}
                        style={{ "--v": shade ? 0.18 + (positive(r[measure]) / max) * 0.62 : 0.5 } as CSSProperties}
                        onPointerEnter={() => setHovered(id)}
                      />
                    ) : (
                      <path key={id} d={d} className="ui-br-land" />
                    );
                  })}
                </svg>
                {active && tip && (
                  <div
                    className="ui-br-tip"
                    data-left={tip.left || undefined}
                    style={{ left: `${tip.x}%`, top: `${tip.y}%` }}
                    role="status"
                  >
                    <div className="ui-br-tip__head">
                      <RegionFlag code={active.flag} />
                      <b>{active.name}</b>
                      <span>{day}</span>
                    </div>
                    <dl>
                      {MEASURES.map((m) => (
                        <div key={m.id} data-on={measure === m.id || undefined}>
                          <dt>{m.long}</dt>
                          <dd className="ui-br-num">{pct(active[m.id])}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                {empty && (
                  <div className="ui-br-map__empty">
                    <EmptyState bare title="No answers yet" text="Once your prompts run in a few countries, they show up here." />
                  </div>
                )}
              </div>
            )}
            {!loading && !empty && (
              <div className="ui-br-legend" aria-hidden="true">
                <span>Low</span>
                <i />
                <span>{pct(max)}</span>
              </div>
            )}
          </div>

          <div className="ui-br-side">
            <div
              className="ui-br-seg ui-br-seg--full"
              role="radiogroup"
              aria-label="Measure"
              onKeyDown={(e) => rovingKey(e, MEASURES.map((m) => m.id), measure, setMeasure)}
            >
              {MEASURES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={measure === m.id}
                  tabIndex={measure === m.id ? 0 : -1}
                  onClick={() => setMeasure(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="ui-br-list">
              <div className="ui-br-row ui-br-row--head" aria-hidden="true">
                <span>Region</span>
                <span>{long}</span>
              </div>
              {loading ? (
                <Loading label="Loading the regions">
                  {SKELETON_WIDTHS.map((width, i) => (
                    <div key={i} className="ui-br-row" data-skel="">
                      <span className="ui-br-row__name">
                        <Skeleton width={16} height={11} radius={2.5} />
                        <Skeleton width={width} height={9} />
                      </span>
                      <Skeleton width={84} height={9} />
                    </div>
                  ))}
                </Loading>
              ) : ranked.length ? (
                <ul aria-label={`Regions by ${long.toLowerCase()}`} onKeyDown={listKey}>
                  {ranked.map((r, i) => {
                    const change = r.change[measure];
                    return (
                      <li key={r.id}>
                        <button
                          type="button"
                          className="ui-br-row"
                          data-on={hovered === r.id || undefined}
                          tabIndex={i === 0 ? 0 : -1}
                          aria-label={`${r.name}: ${long} ${pct(r[measure])}, ${delta(change)} on the period before`}
                          onPointerEnter={() => setHovered(r.id)}
                          onPointerLeave={() => setHovered(null)}
                          onFocus={() => setHovered(r.id)}
                          onBlur={() => setHovered(null)}
                          onClick={() => {
                            const next = areaOf(r.id);
                            setArea((current) => (current === next ? "world" : next));
                          }}
                        >
                          <span className="ui-br-row__name">
                            <RegionFlag code={r.flag} />
                            <span dir="auto" title={r.name}>
                              {r.name}
                            </span>
                          </span>
                          <span className="ui-br-row__nums">
                            <span className="ui-br-num">{pct(r[measure])}</span>
                            <span
                              className="ui-br-num ui-br-delta"
                              data-dir={change >= 0.05 ? "up" : change <= -0.05 ? "down" : undefined}
                            >
                              {delta(change)}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState bare title="No regions yet" text="Countries show up as answers come in from them." />
              )}
            </div>
          </div>
        </section>
        {toast}
      </div>
    </AppShell>
  );
}
