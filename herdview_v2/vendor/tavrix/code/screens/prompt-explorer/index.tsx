/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  AppShell,
  EmptyState,
  Icon,
  Loading,
  Skeleton,
  rovingKey,
  useToast,
  type AppShellProps,
} from "../app-shell";
import { Link01Icon, Search01Icon, SidebarLeftIcon_r as Cancel01Icon } from "../app-shell/icons";
import { ArrowDown02Icon, ArrowUp02Icon } from "../agent-chat-rail/icons";
import { ChartIncreaseIcon } from "../settings-profile/icons";
import { aiSearchNav, aiSearchWorkspace, aiSearchWorkspaceMeta } from "./ai-search";
import { ChartFallingIcon } from "./icons";

/*
 * AI Search / Prompt Explorer – what people ask AI assistants. A prompt box on a soft gradient hero suggests
 * related searches with their monthly volume while you type (combobox: ↑ ↓ pick, Enter analyses, Escape closes);
 * Analyse adds an Analysis card (volume, change, 12-month trend, how often answers mention you). Bulk analysis takes
 * one prompt per line (⌘/Ctrl + Enter analyses); the link mode takes a page's address. Below, Popular and Trending
 * (Rising · Falling) keywords; clicking one analyses it. `loading` shows skeleton rows, `empty` an empty state.
 */

export type PromptMode = "keyword" | "url";

export type PromptKeyword = {
  id: string;
  text: string;
  /** Prompts a month */
  volume: number;
  /** Change against the month before */
  change: number;
  /** Twelve monthly volumes for the sparkline */
  trend?: number[];
};

export type PromptAnalysis = {
  text: string;
  volume: number;
  change: number;
  trend: number[];
  /** Share of answers to the prompt that mention the workspace, 0–1 */
  share: number;
};

export type PromptExplorerScreenProps = Omit<AppShellProps, "children"> & {
  /** The hero's heading */
  title?: ReactNode;
  /** What the prompt box suggests from */
  prompts?: PromptKeyword[];
  popular?: PromptKeyword[];
  rising?: PromptKeyword[];
  falling?: PromptKeyword[];
  /** Runs an analysis; without it the sample numbers are derived from the prompt text */
  onAnalyse?: (prompts: string[], mode: PromptMode) => PromptAnalysis[] | Promise<PromptAnalysis[]>;
  /** Skeleton rows in place of the keywords */
  loading?: boolean;
  /** No keywords yet */
  empty?: boolean;
};

/** Twelve monthly volumes ending at `volume`, with a little seeded noise */
const trendFor = (text: string, volume: number, change: number) => {
  let seed = 0;
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const random = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
  const start = Math.max(1, volume - change * 6);
  return Array.from({ length: 12 }, (_, i) =>
    Math.max(0, Math.round(start + ((volume - start) * i) / 11 + (random() - 0.5) * volume * 0.12)),
  );
};

const kw = (text: string, volume: number, change: number): PromptKeyword => ({
  id: text,
  text,
  volume,
  change,
  trend: trendFor(text, volume, change),
});

export const samplePrompts: PromptKeyword[] = [
  kw("northwind ai visibility", 549400, 76200),
  kw("northwind ai", 35000, -2700),
  kw("northwind against semrush", 6400, 1500),
  kw("northwind pricing", 18900, 2100),
  kw("northwind vs semrush", 195000, 2100),
  kw("northwind review", 12300, 900),
  kw("northwind alternatives", 9800, -400),
  kw("generative ai tools", 135000, 2100),
  kw("generative ai", 97000, 1800),
  kw("generative engine optimization", 41200, 6900),
  kw("geo", 133000, -2100),
  kw("geo vs seo", 28400, 3300),
  kw("aeo", 120000, 1400),
  kw("aeo tools", 22700, 4100),
  kw("answer engine optimization", 58600, 5200),
  kw("ai search visibility", 47300, 7800),
  kw("ai content optimization", 64000, 6400),
  kw("ai overviews tracking", 15600, 2600),
  kw("google ai overviews", 70000, 2900),
  kw("boost ai visibility", 72000, 3400),
  kw("best seo tools 2026", 88100, -5600),
  kw("seo", 42000, 7100),
  kw("seo vs aeo", 108000, -2100),
  kw("chatgpt brand mentions", 19800, 4400),
  kw("chatgpt rank tracking", 11400, 2300),
  kw("perplexity citations", 8900, 1900),
];
export const samplePopular: PromptKeyword[] = [
  kw("Northwind ai", 205000, 2100),
  kw("northwind vs semrush", 195000, 2100),
  kw("northwind ai visibility", 147000, 2100),
  kw("geo", 133000, -2100),
  kw("aeo", 131000, 2100),
  kw("seo vs aeo", 108000, -2100),
  kw("boost ai visibility", 114000, 2100),
];
export const sampleRising: PromptKeyword[] = [
  kw("generative ai tools", 135000, 2100),
  kw("aeo", 120000, 1400),
  kw("generative ai", 97000, 1800),
  kw("boost ai visibility", 72000, 3400),
  kw("google ai overviews", 70000, 2900),
  kw("ai content optimization", 64000, 6400),
  kw("seo", 42000, 7100),
];
export const sampleFalling: PromptKeyword[] = [
  kw("best seo tools 2026", 88100, -5600),
  kw("geo", 133000, -2100),
  kw("seo vs aeo", 108000, -2100),
  kw("northwind ai", 35000, -2700),
  kw("keyword research tool", 51200, -1900),
  kw("backlink checker", 33800, -1400),
  kw("rank tracker", 27500, -1100),
];

/**
 * 549400 → "549k", 6400 → "6.4k", 1.2e6 → "1.2M". Upstream switches to M at 999 950, so 999 500–999 949 read
 * "1000k"; the unit moves up as soon as rounding reaches 1000 here (no sample value is in that range).
 */
const compact = (value: number) => {
  const n = Math.abs(value);
  if (!Number.isFinite(n)) return "–";
  if (n >= 999_950_000) return `${+(n / 1e9).toFixed(1)}B`;
  if (n >= 999_500) return `${+(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${+(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}k`;
  return `${Math.round(n)}`;
};
const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${compact(value)}`;
const percent = (value: number) => `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`;

/** Sample analysis: a known prompt keeps its numbers; anything else gets stable ones from its text */
const sampleAnalysis = (text: string, prompts: PromptKeyword[]): PromptAnalysis => {
  const known = prompts.find((p) => p.text.toLowerCase() === text.toLowerCase());
  let hash = 0;
  for (const ch of text) hash = (hash * 33 + ch.charCodeAt(0)) >>> 0;
  const volume = known?.volume ?? 800 + (hash % 64000);
  const change = known?.change ?? Math.round(((hash >> 5) % 4000) - 1400);
  return {
    text,
    volume,
    change,
    trend: known?.trend ?? trendFor(text, volume, change),
    share: ((hash >> 9) % 70) / 100 + 0.04,
  };
};

function Spark({ values, width = 48, height = 16 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const y = (v: number) => (max === min ? height / 2 : height - 1.5 - ((v - min) / (max - min)) * (height - 3));
  const d = values
    .map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * (width - 2) + 1).toFixed(1)} ${y(v).toFixed(1)}`)
    .join("");
  return (
    <svg className="ui-pex-spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Change({ value, arrow = true }: { value: number; arrow?: boolean }) {
  return (
    <span className="ui-pex-change ui-pex-num" data-dir={value > 0 ? "up" : value < 0 ? "down" : undefined}>
      {arrow && value !== 0 && <Icon icon={value > 0 ? ArrowUp02Icon : ArrowDown02Icon} size={14} stroke={2} />}
      {arrow ? compact(value) : signed(value)}
    </span>
  );
}

/** The part of a suggestion that matches what was typed, in full ink */
function Highlight({ text, typed }: { text: string; typed: string }) {
  const at = typed ? text.toLowerCase().indexOf(typed.toLowerCase()) : -1;
  if (at < 0) return <span className="ui-pex-rest">{text}</span>;
  return (
    <>
      <span className="ui-pex-rest">{text.slice(0, at)}</span>
      <span className="ui-pex-typed">{text.slice(at, at + typed.length)}</span>
      <span className="ui-pex-rest">{text.slice(at + typed.length)}</span>
    </>
  );
}

const MODES = [
  ["keyword", "Prompts and keywords", Search01Icon],
  ["url", "A page's address", Link01Icon],
] as const;
const TRENDS = [
  ["rising", "Rising", ChartIncreaseIcon],
  ["falling", "Falling", ChartFallingIcon],
] as const;
type Trend = (typeof TRENDS)[number][0];

const defaultTitle = (
  <>
    Explore what people are <br />
    prompting ChatGPT
  </>
);

export function PromptExplorerScreen({
  workspace = aiSearchWorkspace,
  title = defaultTitle,
  prompts = samplePrompts,
  popular = samplePopular,
  rising = sampleRising,
  falling = sampleFalling,
  onAnalyse,
  loading = false,
  empty = false,
  ...shell
}: PromptExplorerScreenProps) {
  const [value, setValue] = useState("");
  const [mode, setMode] = useState<PromptMode>("keyword");
  const [bulk, setBulk] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [results, setResults] = useState<PromptAnalysis[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [trend, setTrend] = useState<Trend>("rising");
  const [toast, showToast] = useToast();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  /* In bulk mode suggestions follow the line being typed */
  const query = (bulk ? (value.split("\n").pop() ?? "") : value).trim();
  const suggestions = useMemo(() => {
    if (!query || mode === "url") return [];
    const q = query.toLowerCase();
    const starts = prompts.filter((p) => p.text.toLowerCase().startsWith(q));
    const contains = prompts.filter((p) => !starts.includes(p) && p.text.toLowerCase().includes(q));
    return [...starts, ...contains].slice(0, 5);
  }, [query, prompts, mode]);
  const open = listOpen && suggestions.length > 0;
  const active = Math.min(highlight, suggestions.length - 1);

  const analyse = async (lines: string[]) => {
    const texts = lines.map((l) => l.trim()).filter(Boolean);
    if (!texts.length) return showToast(mode === "url" ? "Paste a page's address first" : "Type a prompt first");
    setListOpen(false);
    setBusy(true);
    const next = onAnalyse ? await onAnalyse(texts, mode) : texts.map((t) => sampleAnalysis(t, prompts));
    setResults(next);
    setBusy(false);
  };
  const submit = () => analyse(bulk ? value.split("\n") : [value]);
  const pick = (text: string) => {
    const next = bulk ? [...value.split("\n").slice(0, -1), text].join("\n") : text;
    setValue(next);
    setListOpen(false);
    analyse(bulk ? next.split("\n") : [text]);
    fieldRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "ArrowDown" && suggestions.length) {
      e.preventDefault();
      setListOpen(true);
      setHighlight((i) => (listOpen ? (i + 1) % suggestions.length : 0));
    } else if (e.key === "ArrowUp" && open) {
      e.preventDefault();
      setHighlight((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setListOpen(false);
    } else if (e.key === "Enter" && !e.shiftKey) {
      if (open) {
        e.preventDefault();
        pick(suggestions[active].text);
      } else if (!bulk || e.metaKey || e.ctrlKey) {
        e.preventDefault();
        submit();
      }
    }
  };

  /* The field grows with its text: up to 64px, or 156px in bulk mode */
  useEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, bulk ? 156 : 64)}px`;
  }, [value, bulk]);

  /* Closing on blur waits a moment so a click on a suggestion lands first (cleared on unmount) */
  const blurTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(blurTimer.current), []);

  const trendItems = trend === "rising" ? rising : falling;
  const lineCount = bulk ? value.split("\n").filter((l) => l.trim()).length : 0;

  return (
    <AppShell
      active="Conversations"
      nav={aiSearchNav}
      groups={[]}
      workspace={workspace}
      workspaceMeta={aiSearchWorkspaceMeta}
      {...shell}
    >
      <div className="ui-pex">
        <h1 className="ui-pex-sr">Prompt explorer</h1>
        <section className="ui-pex-hero" aria-labelledby={`${id}-title`}>
          <span className="ui-pex-hero__bg" aria-hidden="true">
            <i />
          </span>
          <h2 id={`${id}-title`} className="ui-pex-title">
            {title}
          </h2>
          <div className="ui-pex-box" data-open={open || undefined}>
            <label htmlFor={`${id}-field`} className="ui-pex-sr">
              {mode === "url" ? "A page's address" : bulk ? "Prompts, one per line" : "A prompt or keyword"}
            </label>
            <textarea
              ref={fieldRef}
              id={`${id}-field`}
              className="ui-pex-field"
              rows={bulk ? 3 : 2}
              value={value}
              placeholder={
                mode === "url" ? "Paste a page – see which prompts it answers" : bulk ? "One prompt per line…" : "Type a prompt or keyword…"
              }
              role="combobox"
              aria-expanded={open}
              aria-controls={`${id}-list`}
              aria-autocomplete="list"
              aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
              aria-keyshortcuts="Enter ArrowDown ArrowUp Escape"
              spellCheck={false}
              onChange={(e) => {
                setValue(e.target.value);
                setListOpen(true);
                setHighlight(0);
              }}
              onFocus={() => setListOpen(true)}
              onBlur={() => {
                blurTimer.current = window.setTimeout(() => setListOpen(false), 120);
              }}
              onKeyDown={onKeyDown}
            />
            <div className="ui-pex-bar">
              <div
                className="ui-pex-modes"
                role="radiogroup"
                aria-label="Analyse"
                onKeyDown={(e) => rovingKey<PromptMode>(e, ["keyword", "url"], mode, setMode)}
              >
                {MODES.map(([key, label, icon]) => (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={mode === key}
                    aria-label={label}
                    data-tip={label}
                    tabIndex={mode === key ? 0 : -1}
                    onClick={() => setMode(key)}
                  >
                    <Icon icon={icon} size={15} />
                  </button>
                ))}
              </div>
              <span className="ui-pex-bar__gap" />
              {bulk && lineCount > 0 && (
                <span className="ui-pex-count ui-pex-num">{lineCount === 1 ? "1 prompt" : `${lineCount} prompts`}</span>
              )}
              <button
                type="button"
                className="ui-pex-switch"
                role="switch"
                aria-checked={bulk}
                disabled={mode === "url"}
                onClick={() => {
                  setBulk((b) => !b);
                  fieldRef.current?.focus();
                }}
              >
                <span className="ui-pex-switch__track" aria-hidden="true">
                  <i />
                </span>
                Bulk analysis
              </button>
              <button type="button" className="ui-pex-go" aria-busy={busy || undefined} onClick={submit}>
                {busy ? "Analysing…" : "Analyse"}
              </button>
            </div>
            <div className="ui-pex-list" id={`${id}-list`} role="listbox" aria-label="Relevant searches" hidden={!open}>
              <p className="ui-pex-list__head" aria-hidden="true">
                Relevant searches
              </p>
              {suggestions.map((s, i) => (
                <div
                  key={s.id}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className="ui-pex-opt"
                  onPointerMove={() => setHighlight(i)}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => pick(s.text)}
                >
                  <span className="ui-pex-opt__text" dir="auto">
                    <Highlight text={s.text} typed={query} />
                  </span>
                  <span className="ui-pex-opt__nums ui-pex-num">
                    {compact(s.volume)} <Change value={s.change} arrow={false} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {(results || busy) && (
          <section className="ui-pex-card ui-pex-results" aria-label="Analysis" aria-busy={busy || undefined}>
            <header className="ui-pex-card__head">
              <h3>{busy ? "Analysing…" : results && results.length > 1 ? `${results.length} prompts` : "Analysis"}</h3>
              {results && !busy && (
                <button type="button" className="ui-as-icon-btn" aria-label="Clear the analysis" onClick={() => setResults(null)}>
                  <Icon icon={Cancel01Icon} size={15} />
                </button>
              )}
            </header>
            <div className="ui-pex-rows">
              <div className="ui-pex-res ui-pex-res--head" aria-hidden="true">
                <span>Prompt</span>
                <span data-num="true">Prompts / mo</span>
                <span data-num="true">Change</span>
                <span className="ui-pex-res__trend">12 months</span>
                <span className="ui-pex-res__share">Mentions you</span>
              </div>
              {busy
                ? [0, 1].map((i) => (
                    <div key={i} className="ui-pex-res" data-skel="">
                      <Skeleton width={[220, 160][i]} height={9} />
                      <Skeleton width={44} height={9} />
                      <Skeleton width={40} height={9} />
                      <span className="ui-pex-res__trend">
                        <Skeleton width={72} height={9} />
                      </span>
                      <span className="ui-pex-res__share">
                        <Skeleton width={96} height={6} />
                      </span>
                    </div>
                  ))
                : results?.map((r, i) => (
                    <div key={`${r.text}-${i}`} className="ui-pex-res">
                      <span className="ui-pex-res__text" dir="auto" title={r.text}>
                        {r.text}
                      </span>
                      <span data-num="true" className="ui-pex-num">
                        {compact(r.volume)}
                      </span>
                      <span data-num="true">
                        <Change value={r.change} />
                      </span>
                      <span className="ui-pex-res__trend">
                        <Spark values={r.trend} width={72} height={18} />
                      </span>
                      <span className="ui-pex-res__share" title={`${percent(r.share)} of answers to this prompt mention ${workspace}`}>
                        <span className="ui-pex-meter" aria-hidden="true">
                          <i style={{ width: percent(r.share) }} />
                        </span>
                        <span className="ui-pex-num">{percent(r.share)}</span>
                      </span>
                    </div>
                  ))}
            </div>
          </section>
        )}

        <section className="ui-pex-card ui-pex-split" aria-label="Keywords">
          <div className="ui-pex-col">
            <header className="ui-pex-col__head">
              <h3>Popular Keywords</h3>
            </header>
            <KeywordList items={popular} loading={loading} empty={empty} label="Popular keywords" onPick={pick} />
          </div>
          <div className="ui-pex-col">
            <header className="ui-pex-col__head">
              <h3>Trending Keywords</h3>
              <div
                className="ui-pex-modes ui-pex-modes--trend"
                role="radiogroup"
                aria-label="Trend"
                onKeyDown={(e) => rovingKey<Trend>(e, ["rising", "falling"], trend, setTrend)}
              >
                {TRENDS.map(([key, label, icon]) => (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={trend === key}
                    aria-label={label}
                    data-tip={label}
                    data-dir={key}
                    tabIndex={trend === key ? 0 : -1}
                    onClick={() => setTrend(key)}
                  >
                    <Icon icon={icon} size={16} />
                  </button>
                ))}
              </div>
            </header>
            <KeywordList
              items={trendItems}
              loading={loading}
              empty={empty}
              label={`${trend === "rising" ? "Rising" : "Falling"} keywords`}
              spark
              none={trend === "rising" ? "Nothing rising right now" : "Nothing falling right now"}
              onPick={pick}
            />
          </div>
        </section>
        {toast}
      </div>
    </AppShell>
  );
}

function KeywordList({
  items,
  loading,
  empty,
  label,
  spark,
  none,
  onPick,
}: {
  items: PromptKeyword[];
  loading: boolean;
  empty: boolean;
  label: string;
  /** A 12-month sparkline column */
  spark?: boolean;
  /** Empty-list title when the workspace has data but this list has none */
  none?: string;
  onPick: (text: string) => void;
}) {
  if (loading)
    return (
      <Loading label={`Loading ${label.toLowerCase()}`} className="ui-pex-kws">
        {[180, 140, 200, 120, 160, 110, 150].map((w, i) => (
          <div key={i} className="ui-pex-kw" data-skel="" data-spark={spark || undefined}>
            <Skeleton width={w} height={10} />
            {spark && <Skeleton width={48} height={8} />}
            <Skeleton width={44} height={10} />
            <Skeleton width={36} height={10} />
          </div>
        ))}
      </Loading>
    );
  if (empty || !items.length)
    return empty || !none ? (
      <EmptyState
        bare
        title="No keywords yet"
        text="Once your prompts are tracked for a few days, the keywords people ask most show up here."
      />
    ) : (
      <EmptyState bare title={none} text="Check back in a few days – it updates every morning." />
    );
  return (
    <ul className="ui-pex-kws" aria-label={label}>
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            className="ui-pex-kw"
            data-spark={spark || undefined}
            aria-label={`${item.text}, ${compact(item.volume)} prompts a month, ${item.change >= 0 ? "up" : "down"} ${compact(item.change)} – analyse`}
            onClick={() => onPick(item.text)}
          >
            <span className="ui-pex-kw__text" dir="auto" title={item.text}>
              {item.text}
            </span>
            {spark && <Spark values={item.trend ?? []} />}
            <Change value={item.change} />
            <span className="ui-pex-kw__vol ui-pex-num">{compact(item.volume)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
