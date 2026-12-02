/* Adapted from Affect UI (components/agent-findings-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

/*
 * Agent Findings (clean style) — a swarm of agents checking something, one calm row per agent
 * with its progress and its critical/warning tallies, and their findings sliding into a short
 * feed as they arrive. The feed is a polite live region; agents are toggle buttons that filter it.
 * Self-contained: the stylesheet is hoisted by React from the <style> tag below (one file, no deps).
 */

export type FindingSeverity = "critical" | "warning" | "note";

export type FindingAgent = {
  id?: string;
  name?: string;
  model?: string;
  /** A logo element (SVG/IMG). Falls back to initials when it fails to load. */
  avatar?: ReactNode | false | null;
  total?: number;
  done?: number;
  status?: "running" | "done" | "failed";
  step?: string;
};

export type Finding = {
  id?: string;
  agentId?: string;
  severity?: FindingSeverity | string;
  title?: string;
  location?: string;
  /** Timestamp (ms), date or date string — used for the “now / 5s / 2m” labels. */
  at?: number | string | Date;
};

export type AgentFindingsProps = {
  agents?: FindingAgent[];
  findings?: Finding[];
  title?: string;
  /** How many findings the feed shows at most — it grows to that height as they come in. */
  rows?: number;
  /** A clock you control for the “2m” times — without it they follow real time. */
  now?: number;
  onOpen?: (finding: Finding) => void;
  className?: string;
};

const ROW = 40;
const number = new Intl.NumberFormat("en");
const label: Record<FindingSeverity, string> = { critical: "Critical", warning: "Warning", note: "Note" };

const toTime = (value: Finding["at"]): number =>
  value instanceof Date ? value.getTime() : typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN;

function ago(at: number, now: number) {
  if (!Number.isFinite(at) || !Number.isFinite(now)) return "";
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 5) return "now";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

const chars = (text: string) =>
  typeof Intl.Segmenter === "function" ? Array.from(new Intl.Segmenter().segment(text), (part) => part.segment) : Array.from(text);

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.filter((word) => /^[\p{L}\p{N}]/u.test(word));
  if (!letters.length) return words.length ? chars(words[0])[0] ?? "" : "";
  return (letters.length > 1 ? [letters[0], letters[letters.length - 1]] : letters)
    .map((word) => chars(word)[0] ?? "")
    .join("")
    .toUpperCase();
}

const whole = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);
const tally = (value: number) => (value > 999 ? "999+" : number.format(value));
const severity = (value: unknown): FindingSeverity => (value === "critical" || value === "warning" ? value : "note");

/** Give duplicate ids distinct React keys, as the feed can contain two findings with one id. */
function keyed<T extends { id?: string }>(items: T[] | undefined) {
  const seen = new Map<string, number>();
  return (Array.isArray(items) ? items : [])
    .filter((item): item is T => Boolean(item) && typeof item === "object")
    .map((item) => {
      const id = String(item.id ?? "");
      const index = seen.get(id) ?? 0;
      seen.set(id, index + 1);
      return { item, id, key: index ? `${id}#${index}` : id };
    });
}

function Mark({ severity }: { severity: FindingSeverity }) {
  const opacities = severity === "critical" ? [1, 1, 1, 0.6] : severity === "warning" ? [1, 0.6, 0.6, 0.3] : [0.6, 0.3, 0.3, 0.3];
  return (
    <svg className="ui-afc__mark" data-severity={severity} width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      {([[0, 0], [5.5, 0], [0, 5.5], [5.5, 5.5]] as const).map(([x, y], i) => (
        <rect key={i} x={x} y={y} width="4.5" height="4.5" rx="1" fill="currentColor" opacity={opacities[i]} />
      ))}
    </svg>
  );
}

function Spark() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" fill="currentColor" />
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function Step({ text }: { text: string }) {
  return <span key={text} className="ui-afc__step" dir="auto" title={text}>{text}</span>;
}

function Avatar({ avatar, name }: { avatar: ReactNode | false | null | undefined; name: string }) {
  const [failed, setFailed] = useState(false);
  const logo = avatar != null && avatar !== false && !failed;
  return (
    <span className="ui-afc__avatar" data-logo={logo ? "" : undefined} onErrorCapture={() => setFailed(true)}>
      {logo ? avatar : initials(name)}
    </span>
  );
}

export function AgentFindings({
  agents,
  findings,
  title = "Verification",
  rows = 4,
  now,
  onOpen,
  className,
}: AgentFindingsProps) {
  const [clock, setClock] = useState(() => Date.now());
  const [selected, setSelected] = useState<string | null>(null);

  // Without a controlled clock, the relative times refresh every five seconds.
  useEffect(() => {
    if (now !== undefined) return;
    const id = window.setInterval(() => setClock(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [now]);

  const current = now ?? clock;
  const shown = Number.isFinite(rows) && rows >= 1 ? Math.floor(rows) : 4;

  const people = keyed(agents).map(({ item, id, key }) => {
    const total = whole(item.total);
    const status = item.status === "running" || item.status === "done" || item.status === "failed" ? item.status : undefined;
    return { ...item, id, key, name: String(item.name ?? "").trim() || id || "Agent", total, done: Math.min(whole(item.done), total), status };
  });

  const found = keyed(findings).map(({ item, id, key }) => ({
    ...item,
    id,
    key,
    src: item,
    agentId: String(item.agentId ?? ""),
    title: String(item.title ?? ""),
    severity: severity(item.severity),
    at: toTime(item.at),
  }));

  const doneTotal = people.reduce((sum, agent) => sum + agent.done, 0);
  const checksTotal = people.reduce((sum, agent) => sum + agent.total, 0);
  const countFor = (kind: FindingSeverity, agentId?: string) =>
    found.filter((finding) => finding.severity === kind && (!agentId || finding.agentId === agentId)).length;
  const critical = countFor("critical");
  const warnings = countFor("warning");

  // The grid reserves space for the widest count and tally so no row shifts as numbers roll.
  const countWidth = Math.max(0, ...people.map((agent) => `${number.format(agent.done)}/${number.format(agent.total)}`.length));
  const foundWidth = Math.max(1, ...people.map((agent) => Math.max(tally(countFor("critical", agent.id)).length, tally(countFor("warning", agent.id)).length)));

  const byId = (id: string) => people.find((agent) => agent.id === id);
  const active = selected ? byId(selected) : undefined;
  const only = active ? selected : null;
  const timeOf = (finding: (typeof found)[number]) => (Number.isFinite(finding.at) ? finding.at : -Infinity);

  const feed = found
    .filter((finding) => !only || finding.agentId === only)
    .sort((a, b) => (timeOf(a) === timeOf(b) ? 0 : timeOf(b) > timeOf(a) ? 1 : -1))
    .slice(0, shown + 1);

  return (
    <div
      className={["ui-afc", className].filter(Boolean).join(" ")}
      style={
        {
          "--ui-afc-rows": shown,
          "--ui-afc-count-w": `${countWidth}ch`,
          "--ui-afc-found-w": `calc(38px + ${foundWidth * 2}ch)`,
        } as CSSProperties
      }
    >
      <style href="ui-agent-findings-clean" precedence="default">{css}</style>

      <div className="ui-afc__card">
        <header className="ui-afc__bar">
          <span className="ui-afc__spark"><Spark /></span>
          <span className="ui-afc__title" title={title}>{title}</span>
          <span className="ui-afc__progress">
            {checksTotal > 0 && `${number.format(doneTotal)} of ${number.format(checksTotal)} ${checksTotal === 1 ? "check" : "checks"}`}
          </span>
          <span className="ui-afc__totals" aria-label={`${number.format(critical)} critical, ${number.format(warnings)} ${warnings === 1 ? "warning" : "warnings"}`}>
            <span data-severity="critical" data-zero={critical === 0 || undefined}>
              <b key={critical}>{number.format(critical)}</b> critical
            </span>
            <span data-severity="warning" data-zero={warnings === 0 || undefined}>
              <b key={warnings}>{number.format(warnings)}</b> {warnings === 1 ? "warning" : "warnings"}
            </span>
          </span>
        </header>

        <ul className="ui-afc__agents" aria-label="Agents">
          {people.length === 0 && <li className="ui-afc__none">No agents yet</li>}
          {people.map((agent) => {
            const status = agent.status ?? (agent.done >= agent.total ? "done" : "running");
            const width = agent.total ? Math.min(100, (agent.done / agent.total) * 100) : 0;
            const isCritical = countFor("critical", agent.id);
            const isWarning = countFor("warning", agent.id);
            const pressed = only === agent.id;
            const step = status === "done" ? "All checks done" : status === "failed" ? "Stopped" : agent.step;
            return (
              <li key={agent.key}>
                <button
                  type="button"
                  className="ui-afc__agent"
                  data-status={status}
                  aria-pressed={pressed}
                  data-dim={only && !pressed ? "" : undefined}
                  title={agent.model ? `${agent.name} · ${agent.model}` : agent.name}
                  onClick={() => setSelected(pressed ? null : agent.id)}
                >
                  <Avatar avatar={agent.avatar} name={agent.name} />
                  <span className="ui-afc__who">
                    <span className="ui-afc__name" dir="auto">{agent.name}</span>
                    <Step text={String(step ?? "")} />
                  </span>
                  <span className="ui-afc__track" aria-hidden="true"><span className="ui-afc__fill" style={{ width: `${width}%` }} /></span>
                  <span className="ui-afc__count">{number.format(agent.done)}/{number.format(agent.total)}</span>
                  <span className="ui-afc__found" aria-label={`${number.format(isCritical)} critical, ${number.format(isWarning)} ${isWarning === 1 ? "warning" : "warnings"}`}>
                    <span data-severity="critical" data-zero={isCritical === 0 || undefined}>
                      <Mark severity="critical" /><b key={isCritical}>{tally(isCritical)}</b>
                    </span>
                    <span data-severity="warning" data-zero={isWarning === 0 || undefined}>
                      <Mark severity="warning" /><b key={isWarning}>{tally(isWarning)}</b>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="ui-afc__feed-head">
          <span className="ui-afc__label">Latest findings</span>
          {active && (
            <button
              type="button"
              className="ui-afc__chip"
              onClick={() => setSelected(null)}
              aria-label={`Show all agents (now only ${active.name})`}
              title={active.name}
            >
              <span className="ui-afc__chip-name">{active.name}</span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>

        <ol className="ui-afc__feed" aria-live="polite" style={{ "--ui-afc-shown": Math.max(1, Math.min(feed.length, shown)) } as CSSProperties}>
          {feed.length === 0 && <li className="ui-afc__empty">Nothing found yet</li>}
          {feed.map((finding, index) => {
            const agentName = byId(finding.agentId)?.name;
            const location = finding.location ? String(finding.location) : "";
            const out = index >= shown;
            return (
              <li key={finding.key} className="ui-afc__slot" style={{ transform: `translateY(${index * ROW}px)` }} data-out={out || undefined} aria-hidden={out || undefined}>
                <button type="button" className="ui-afc__finding" tabIndex={out ? -1 : 0} onClick={() => onOpen?.(finding.src)}>
                  <span className="ui-afc__in">
                    <Mark severity={finding.severity} />
                    <span className="ui-afc__sr">{label[finding.severity]}: </span>
                    <span className="ui-afc__ftitle" dir="auto" title={finding.title}>{finding.title}</span>
                    <span className="ui-afc__meta" title={[agentName, location].filter(Boolean).join(" · ") || undefined}>
                      {agentName && <span className="ui-afc__who-name">{agentName}</span>}
                      {agentName && location && <span className="ui-afc__dot">·</span>}
                      {location && <code>{location}</code>}
                    </span>
                    <span className="ui-afc__time">{ago(finding.at, current)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export default AgentFindings;

/* The original stylesheet, inlined so the component stays a single file. */
const css = `.ui-afc{--ui-afc-card:#ffffff;--ui-afc-strong:var(--aui-ink,#000000);--ui-afc-ink:var(--aui-ink,rgba(0,0,0,0.88));--ui-afc-text:rgba(0,0,0,0.61);--ui-afc-muted:var(--aui-muted,rgba(0,0,0,0.45));--ui-afc-faint:var(--aui-placeholder,rgba(0,0,0,0.27));--ui-afc-line:var(--aui-border,rgba(0,0,0,0.06));--ui-afc-fill:rgba(0,0,0,0.06);--ui-afc-hover:var(--aui-subtle,rgba(0,0,0,0.025));--ui-afc-select:rgba(0,0,0,0.04);--ui-afc-run-bg:rgba(0,96,226,0.1);--ui-afc-run-edge:rgba(0,96,226,0.32);--ui-afc-done-bg:rgba(0,0,0,0.05);--ui-afc-done-edge:rgba(0,0,0,0.1);--ui-afc-fail-bg:#f52b0018;--ui-afc-fail-edge:color-mix(in srgb,var(--aui-red,#f04438) 34%,transparent);--ui-afc-crit:var(--aui-danger,#c4320a);--ui-afc-warn:var(--aui-warning,#b25e00);--ui-afc-note:rgba(0,96,226,0.8);--ui-afc-focus:var(--aui-focus,rgba(0,96,226,0.7));--ui-afc-shadow:0 0 0 0.5px rgba(0,0,0,0.06),0 1px 1px -1px rgba(0,0,0,0.1),0 1px 2px 0 rgba(0,0,0,0.05);--ui-afc-ease:var(--aui-ease,cubic-bezier(0.22,1,0.36,1));--ui-afc-row:${ROW}px;position:relative;box-sizing:border-box;width:100%;max-width:640px;container-type:inline-size;font-family:var(--aui-font,"Inter","InterVariable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);font-size:13px;font-weight:400;line-height:20px;color:var(--aui-muted,var(--ui-afc-text));text-align:left;-webkit-font-smoothing:antialiased}.ui-afc *,.ui-afc *::before,.ui-afc *::after{box-sizing:border-box}:where(.ui-afc) button{margin:0;padding:0;border:0;background:none;font:inherit;color:inherit;text-align:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}.ui-afc button:focus-visible{outline:2px solid var(--ui-afc-focus);outline-offset:-2px}.ui-afc :is(ul,ol){margin:0;padding:0;list-style:none}.ui-afc svg{display:block;flex:none}.ui-afc b{font-weight:500}.ui-afc__sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.ui-afc__card{border-radius:var(--aui-radius-lg,10px);background:var(--aui-surface,var(--ui-afc-card));box-shadow:var(--aui-shadow-card,var(--ui-afc-shadow));overflow:hidden}.ui-afc__bar{display:flex;align-items:center;gap:10px;min-width:0;padding:14px 16px;border-bottom:0.5px solid var(--ui-afc-line)}.ui-afc__spark{display:grid;flex:none;place-items:center;width:16px;color:rgba(0,96,226,0.765)}.ui-afc__title{font-weight:500;color:var(--ui-afc-strong);white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}.ui-afc__progress{flex:1 0 auto;min-width:0;overflow:hidden;font-size:12px;line-height:16px;color:var(--ui-afc-muted);white-space:nowrap;text-overflow:ellipsis;font-variant-numeric:tabular-nums}.ui-afc__totals{display:flex;flex:none;gap:12px;font-size:12px;line-height:16px;white-space:nowrap}.ui-afc__totals>span{display:inline-flex;align-items:center;gap:6px;transition:color 300ms ease}.ui-afc__totals>span::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}.ui-afc__totals [data-severity="critical"]{color:var(--ui-afc-crit)}.ui-afc__totals [data-severity="warning"]{color:var(--ui-afc-warn)}.ui-afc__totals [data-zero]{color:var(--ui-afc-faint)}.ui-afc__totals b,.ui-afc__found b{display:inline-block;font-variant-numeric:tabular-nums;animation:ui-afc-roll 420ms var(--ui-afc-ease)}.ui-afc__agents{padding:6px 6px 2px}.ui-afc__agent{display:grid;grid-template-columns:24px minmax(0,1fr) 128px max(40px,var(--ui-afc-count-w)) max(60px,var(--ui-afc-found-w));align-items:center;gap:12px;width:100%;height:48px;padding:0 10px;border-radius:calc(var(--aui-radius-lg,10px) - 2px);transition:background-color 160ms ease,opacity 220ms ease}.ui-afc__agent:hover{background:var(--ui-afc-hover)}.ui-afc__agent[aria-pressed="true"]{background:var(--ui-afc-select)}.ui-afc__agent[data-dim]{opacity:0.5}.ui-afc__agent[data-dim]:hover{opacity:0.8}.ui-afc__avatar{display:grid;place-items:center;width:24px;height:24px;overflow:hidden;border-radius:6px;background:var(--ui-afc-fill);font-size:10px;font-weight:500;letter-spacing:0.3px;color:var(--ui-afc-text)}.ui-afc__avatar[data-logo]{background:var(--ui-afc-card);box-shadow:var(--ui-afc-shadow)}.ui-afc__avatar>svg{width:14px;height:14px}.ui-afc__avatar>img{display:block;width:100%;height:100%;object-fit:cover}.ui-afc__who{display:grid;min-width:0}.ui-afc__name{overflow:hidden;font-weight:500;line-height:18px;color:var(--ui-afc-ink);white-space:nowrap;text-overflow:ellipsis}.ui-afc__step{overflow:hidden;font-size:12px;line-height:16px;color:var(--ui-afc-muted);white-space:nowrap;text-overflow:ellipsis;animation:ui-afc-swap 360ms var(--ui-afc-ease)}.ui-afc__track{position:relative;height:6px;border-radius:3px;background:var(--ui-afc-fill);overflow:hidden}.ui-afc__fill{position:absolute;inset:0 auto 0 0;overflow:hidden;border-radius:3px;background:var(--ui-afc-done-bg);box-shadow:inset 0 0 0 0.5px var(--ui-afc-done-edge);transition:width 700ms var(--ui-afc-ease),background-color 300ms ease}.ui-afc__agent[data-status="running"] .ui-afc__fill{background:var(--ui-afc-run-bg);box-shadow:inset 0 0 0 0.5px var(--ui-afc-run-edge)}.ui-afc__agent[data-status="failed"] .ui-afc__fill{background:var(--ui-afc-fail-bg);box-shadow:inset 0 0 0 0.5px var(--ui-afc-fail-edge)}.ui-afc__agent[data-status="running"] .ui-afc__fill::before{content:"";position:absolute;inset:0 auto 0 0;width:40px;background:linear-gradient(90deg,transparent,var(--ui-afc-card),transparent);opacity:0.7;animation:ui-afc-sheen 1500ms linear infinite}.ui-afc__agent[data-status="running"] .ui-afc__fill::after{content:"";position:absolute;inset:0 0 0 auto;width:18px;background:linear-gradient(90deg,transparent,var(--ui-afc-run-edge));animation:ui-afc-breathe 1100ms ease-in-out infinite alternate}.ui-afc__count{font-size:12px;line-height:16px;color:var(--ui-afc-muted);text-align:right;font-variant-numeric:tabular-nums}.ui-afc__found{display:flex;justify-content:flex-end;gap:10px;font-size:12px;line-height:16px}.ui-afc__found>span{display:inline-flex;align-items:center;gap:4px;min-width:22px}.ui-afc__found [data-zero]{opacity:0.28}.ui-afc__found [data-zero] .ui-afc__mark{color:var(--ui-afc-faint)}.ui-afc__found [data-severity="critical"] b{color:var(--ui-afc-crit)}.ui-afc__found [data-severity="warning"] b{color:var(--ui-afc-warn)}.ui-afc__found [data-zero] b{color:var(--ui-afc-muted)}.ui-afc__mark[data-severity="critical"]{color:var(--ui-afc-crit)}.ui-afc__mark[data-severity="warning"]{color:var(--ui-afc-warn)}.ui-afc__mark[data-severity="note"]{color:var(--ui-afc-note)}.ui-afc__feed-head{display:flex;align-items:center;gap:8px;height:40px;margin-top:4px;padding:0 16px;border-top:0.5px solid var(--ui-afc-line)}.ui-afc__label{font-size:10px;font-weight:500;line-height:16px;letter-spacing:0.5px;text-transform:uppercase;color:var(--ui-afc-muted)}.ui-afc__chip{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 6px 0 8px;border-radius:calc(var(--aui-radius-sm,5px) + 1px);background:var(--ui-afc-fill);font-size:12px;font-weight:500;line-height:16px;color:var(--ui-afc-ink);animation:ui-afc-swap 260ms var(--ui-afc-ease)}.ui-afc__chip{max-width:60%}.ui-afc__chip-name{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.ui-afc__chip svg{color:var(--ui-afc-muted)}.ui-afc__feed{position:relative;height:calc(var(--ui-afc-shown,var(--ui-afc-rows)) * var(--ui-afc-row) + 8px);transition:height 520ms var(--ui-afc-ease);margin:0 6px;padding-bottom:8px;overflow:hidden}.ui-afc__slot{position:absolute;top:0;right:0;left:0;height:var(--ui-afc-row);transition:transform 520ms var(--ui-afc-ease),opacity 320ms ease}.ui-afc__slot[data-out]{opacity:0;pointer-events:none}.ui-afc__finding{display:block;width:100%;height:100%;border-radius:calc(var(--aui-radius-lg,10px) - 2px);transition:background-color 160ms ease}.ui-afc__finding:hover{background:var(--ui-afc-hover)}.ui-afc__in{display:flex;align-items:center;gap:10px;height:100%;min-width:0;padding:0 10px;animation:ui-afc-in 560ms var(--ui-afc-ease)}.ui-afc__ftitle{flex:0 1 auto;min-width:0;overflow:hidden;color:var(--ui-afc-ink);white-space:nowrap;text-overflow:ellipsis}.ui-afc__meta{display:flex;flex:1 1 0;align-items:center;gap:6px;min-width:0;overflow:hidden;font-size:12px;line-height:16px;color:var(--ui-afc-muted);white-space:nowrap}.ui-afc__meta code{overflow:hidden;font-family:var(--aui-font-mono,ui-monospace,"SF Mono",Menlo,monospace);font-size:11.5px;text-overflow:ellipsis}.ui-afc__who-name{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}.ui-afc__meta code{flex:0 1 auto;min-width:0}.ui-afc__dot{color:var(--ui-afc-faint)}.ui-afc__time{flex:none;min-width:28px;font-size:12px;line-height:16px;color:var(--ui-afc-faint);text-align:right;font-variant-numeric:tabular-nums}.ui-afc__none{display:grid;place-items:center;height:48px;font-size:12px;color:var(--ui-afc-muted)}.ui-afc__empty{display:grid;place-items:center;height:var(--ui-afc-row);font-size:12px;color:var(--ui-afc-muted)}@keyframes ui-afc-in{from{opacity:0;transform:translateY(-10px);filter:blur(2px)}}@keyframes ui-afc-swap{from{opacity:0;transform:translateY(3px)}}@keyframes ui-afc-roll{from{opacity:0;transform:translateY(-5px)}}@keyframes ui-afc-sheen{from{transform:translateX(-40px)}to{transform:translateX(160px)}}@keyframes ui-afc-breathe{from{opacity:0.45}to{opacity:1}}@container (max-width:480px){.ui-afc__agent{grid-template-columns:24px minmax(0,1fr) 64px max(52px,var(--ui-afc-found-w));gap:10px}.ui-afc__count{display:none}.ui-afc__progress{display:none}.ui-afc__meta{display:none}.ui-afc__ftitle{flex:1}}@media (prefers-reduced-motion:reduce){.ui-afc *,.ui-afc *::before,.ui-afc *::after{animation:none!important;transition:none!important}}:where(.dark,[data-theme="dark"]) .ui-afc{--ui-afc-card:#1c1c1f;--ui-afc-strong:var(--aui-ink,#ffffff);--ui-afc-ink:var(--aui-ink,rgba(255,255,255,0.9));--ui-afc-text:rgba(255,255,255,0.62);--ui-afc-muted:var(--aui-muted,rgba(255,255,255,0.45));--ui-afc-faint:var(--aui-placeholder,rgba(255,255,255,0.28));--ui-afc-line:var(--aui-border,rgba(255,255,255,0.08));--ui-afc-fill:rgba(255,255,255,0.08);--ui-afc-hover:var(--aui-subtle,rgba(255,255,255,0.04));--ui-afc-select:rgba(255,255,255,0.06);--ui-afc-run-bg:color-mix(in srgb,var(--aui-blue,#4fb0fe) 18%,transparent);--ui-afc-run-edge:color-mix(in srgb,var(--aui-blue,#4fb0fe) 50%,transparent);--ui-afc-done-bg:rgba(255,255,255,0.08);--ui-afc-done-edge:rgba(255,255,255,0.14);--ui-afc-fail-bg:#ff35232b;--ui-afc-fail-edge:color-mix(in srgb,var(--aui-red,#ff6b5f) 45%,transparent);--ui-afc-crit:var(--aui-danger,#ff8a7a);--ui-afc-warn:var(--aui-warning,#ffb35c);--ui-afc-note:var(--aui-blue,#4fb0fe);--ui-afc-focus:var(--aui-focus,rgba(77,141,255,0.8));--ui-afc-shadow:0 0 0 0.5px rgba(255,255,255,0.1),0 1px 2px 0 rgba(0,0,0,0.4)}:where(.dark,[data-theme="dark"]) .ui-afc__spark{color:var(--aui-info,#4fb0fe)}:where(.dark,[data-theme="dark"]) .ui-afc__agent[data-status="running"] .ui-afc__fill::before{background:linear-gradient(90deg,transparent,rgba(255,255,255,0.14),transparent)}`;
