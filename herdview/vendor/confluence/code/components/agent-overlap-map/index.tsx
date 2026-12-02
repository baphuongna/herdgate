/* Adapted from Affect UI (components/agent-overlap-map-clean), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

/*
 * Agent Overlap Map (clean style) — where the agents of several people collide. Conflicts are
 * badges in the middle, the agents involved sit on the left and right, and curves join them.
 * Every agent and every conflict is a button with a card; severity is in the badge text too.
 * Self-contained: the stylesheet is hoisted by React from the <style> tag below (one file, no deps).
 */

export type OverlapSeverity = "high" | "medium" | "low";

export type OverlapSide = {
  personId: string;
  agentName: string;
  harness?: string;
};

export type OverlapPerson = {
  id: string;
  name: string;
  /** What the person works on — shown in their agent's card. */
  note?: string;
};

export type OverlapConflict = {
  id: string;
  label: string;
  title: string;
  severity: OverlapSeverity;
  sides: OverlapSide[];
};

export type OverlapHarness = {
  name?: string;
  logo?: ReactNode;
};

export type AgentOverlapMapProps = {
  people: OverlapPerson[];
  conflicts: OverlapConflict[];
  harnesses?: Record<string, OverlapHarness>;
  selectedPersonId?: string | null;
  selectedConflictId?: string | null;
  highlightedConflictId?: string | null;
  onSelectPerson?: (id: string | null) => void;
  onSelectConflict?: (id: string | null) => void;
  onHighlightConflict?: (id: string | null) => void;
  height?: number;
  title?: string;
  className?: string;
};

type AgentNode = {
  key: string;
  personId: string;
  agentName: string;
  harness?: string;
  conflicts: string[];
  color: string;
};

const SEVERITY_TEXT: Record<OverlapSeverity, string> = {
  high: "Needs a decision",
  medium: "Heads-up",
  low: "Minor",
};

const COLORS = [
  "var(--ui-aomc-agent)",
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.8)",
  "rgba(242, 138, 46, 0.82)",
  "rgba(95, 200, 138, 0.8)",
  "rgba(238, 62, 158, 0.78)",
];

const NODE_H = 44;
const BADGE_H = 40;
const PIXEL_DELAY = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** The first word with a letter in it — "🦊 Kit Fox" shows as "Kit". */
const firstName = (name: string) =>
  name.trim().split(/\s+/).find((word) => /\p{L}/u.test(word)) || name.trim() || name;

const formatList = (values: string[]) => {
  try {
    return new Intl.ListFormat("en", { type: "conjunction" }).format(values);
  } catch {
    return values.join(", ");
  }
};

/** A stable nine-pixel pattern for a node, with a diagonal wave when it's busy. */
function pixels(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  for (let i = 0; i < 64; i++) {
    const bits = (hash >> (i % 26)) & 63;
    const on = [0, 1, 2].flatMap((row) => {
      const left = (bits >> (row * 2)) & 1;
      return [left, (bits >> (row * 2 + 1)) & 1, left];
    });
    if (on.filter(Boolean).length >= 5) return on;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function Mark({ id, busy, full }: { id: string; busy?: boolean; full?: boolean }) {
  const on = full ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : pixels(id);
  return (
    <span className="ui-aomc__mark" data-busy={busy ? "" : undefined} data-full={full ? "" : undefined} aria-hidden="true">
      {on.map((lit, index) => (
        <i key={index} data-on={lit ? "" : undefined} style={{ animationDelay: `${PIXEL_DELAY[index]}ms` }} />
      ))}
    </span>
  );
}

export function AgentOverlapMap({
  people,
  conflicts,
  harnesses = {},
  selectedPersonId,
  selectedConflictId,
  highlightedConflictId,
  onSelectPerson,
  onSelectConflict,
  onHighlightConflict,
  height = 0,
  title = "Agent overlaps",
  className,
}: AgentOverlapMapProps) {
  const [ownPerson, setOwnPerson] = useState<string | null>(null);
  const [ownConflict, setOwnConflict] = useState<string | null>(null);
  const [ownHighlight, setOwnHighlight] = useState<string | null>(null);

  const personId = selectedPersonId === undefined ? ownPerson : selectedPersonId;
  const conflictId = selectedConflictId === undefined ? ownConflict : selectedConflictId;
  const highlightId = highlightedConflictId === undefined ? ownHighlight : highlightedConflictId;

  const selectPerson = (id: string | null) => {
    setOwnPerson(id);
    onSelectPerson?.(id);
  };
  const selectConflict = (id: string | null) => {
    setOwnConflict(id);
    onSelectConflict?.(id);
  };
  const highlightConflict = (id: string | null) => {
    setOwnHighlight(id);
    onHighlightConflict?.(id);
  };

  const [near, setNear] = useState<string | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const node = mapRef.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    setWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);

  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);

  const validConflicts = useMemo(
    () =>
      conflicts
        .map((conflict) => ({
          ...conflict,
          sides: conflict.sides.filter(
            (side, index, sides) =>
              peopleById.has(side.personId) &&
              sides.findIndex((other) => other.personId === side.personId && other.agentName === side.agentName) === index,
          ),
        }))
        .filter((conflict) => conflict.sides.length > 0),
    [conflicts, peopleById],
  );

  const agents = useMemo(() => {
    const byKey = new Map<string, AgentNode>();
    validConflicts.forEach((conflict) =>
      conflict.sides.forEach((side) => {
        const key = `${side.personId}\u0000${side.agentName}`;
        const node: AgentNode = byKey.get(key) ?? {
          key,
          personId: side.personId,
          agentName: side.agentName,
          harness: side.harness,
          conflicts: [],
          color: COLORS[byKey.size % COLORS.length],
        };
        node.conflicts.push(conflict.id);
        byKey.set(key, node);
      }),
    );
    return [...byKey.values()];
  }, [validConflicts]);

  const nodeFor = (side: OverlapSide) =>
    agents.find((node) => node.personId === side.personId && node.agentName === side.agentName);

  const wide = width >= 560;

  const layout = useMemo(() => {
    if (!width || !agents.length) return null;

    const shared = (a: AgentNode, b: AgentNode) => a.conflicts.filter((id) => b.conflicts.includes(id)).length;
    const ordered = [...agents].sort((a, b) => b.conflicts.length - a.conflicts.length);
    const chain: AgentNode[] = [];
    while (ordered.length) {
      const last = chain[chain.length - 1];
      let best = 0;
      if (last) ordered.forEach((node, index) => {
        if (shared(last, node) > shared(last, ordered[best])) best = index;
      });
      chain.push(ordered.splice(best, 1)[0]);
    }

    let left = wide ? chain.filter((_, index) => index % 2 === 0) : chain;
    let right = wide ? chain.filter((_, index) => index % 2 === 1) : [];
    let column = [...validConflicts];

    const spread = (count: number, index: number) => (count > 1 ? index / (count - 1) : 0.5);
    const average = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0.5);
    const findNode = (side: OverlapSide) => agents.find((node) => node.personId === side.personId && node.agentName === side.agentName) as AgentNode;
    const nodeAt = (node: AgentNode) =>
      left.includes(node) ? spread(left.length, left.indexOf(node)) : spread(right.length, right.indexOf(node));
    const nodeScore = (conflict: OverlapConflict) => average(conflict.sides.map((side) => nodeAt(findNode(side))));
    const badgeScore = (node: AgentNode) =>
      average(node.conflicts.map((id) => spread(column.length, column.findIndex((conflict) => conflict.id === id))));

    for (let i = 0; i < 4; i++) {
      column = [...column].sort((a, b) => nodeScore(a) - nodeScore(b));
      left = [...left].sort((a, b) => badgeScore(a) - badgeScore(b));
      right = [...right].sort((a, b) => badgeScore(a) - badgeScore(b));
    }

    const h = Math.max(height, Math.max(left.length * NODE_H, right.length * NODE_H, column.length * BADGE_H) + 28);
    const center = (count: number, step: number, index: number) => h / 2 + (index - (count - 1) / 2) * step;
    const nodeW = wide ? Math.min(196, width * 0.3) : Math.min(190, width * 0.5);
    const placed = [
      ...left.map((node, index) => ({ node, side: "left" as const, x: 0, y: center(left.length, NODE_H, index) })),
      ...right.map((node, index) => ({ node, side: "right" as const, x: width - nodeW, y: center(right.length, NODE_H, index) })),
    ];
    const badgeX = wide ? width / 2 : width - 24;

    return {
      placed,
      badges: column.map((conflict, index) => ({ conflict, x: badgeX, y: center(column.length, BADGE_H, index) })),
      h,
      nodeW,
      badgeMax: wide ? Math.min(180, width - nodeW * 2 - 48) : Math.max(64, width - nodeW - 24),
    };
  }, [width, wide, agents, validConflicts, height]);

  const [openAgent, setOpenAgent] = useState<string | null>(null);
  const openKey =
    openAgent && (!personId || agents.find((node) => node.key === openAgent)?.personId === personId)
      ? openAgent
      : personId
        ? (agents.find((node) => node.personId === personId)?.key ?? null)
        : null;
  const openItem = openKey ? `a:${openKey}` : conflictId ? `c:${conflictId}` : null;

  useEffect(() => {
    if (!openItem) return;
    const close = (restoreFocus: boolean) => {
      const key = openItem;
      if (openKey) {
        setOpenAgent(null);
        setOwnPerson(null);
        onSelectPerson?.(null);
      }
      if (conflictId) {
        setOwnConflict(null);
        onSelectConflict?.(null);
      }
      if (restoreFocus && key) mapRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest?.(".ui-aomc__pop, .ui-aomc__agent, .ui-aomc__badge") || !mapRef.current?.contains(target)) close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [openItem, openKey, conflictId, onSelectPerson, onSelectConflict]);

  const popRef = useRef<HTMLDivElement>(null);
  const [popHeight, setPopHeight] = useState(0);
  useLayoutEffect(() => {
    if (popRef.current) setPopHeight(popRef.current.offsetHeight);
  }, [openItem, width]);

  const logoFor = (harness?: string) =>
    harness && harnesses[harness]?.logo ? (
      <span className="ui-aomc__logo" aria-hidden="true">{harnesses[harness].logo}</span>
    ) : null;

  const nearNode = agents.find((node) => node.key === near);
  const isLit = (id: string) => highlightId === id || !!nearNode?.conflicts.includes(id);
  const anyLit = !!highlightId || !!nearNode;
  const inSync = people.filter((person) => !validConflicts.some((conflict) => conflict.sides.some((side) => side.personId === person.id)));

  return (
    <section className={["ui-aomc", className].filter(Boolean).join(" ")} aria-label={title}>
      <style href="ui-agent-overlap-map-clean" precedence="default">{css}</style>

      <div className="ui-aomc__head">
        <span className="ui-aomc__title">
          <b>{title}</b>
          {validConflicts.length ? <span className="ui-aomc__count">{validConflicts.length}</span> : null}
        </span>
        {validConflicts.length ? (
          <ul className="ui-aomc__legend" aria-label="Severity">
            {(["high", "medium", "low"] as const).map((severity) => (
              <li key={severity}>
                <i className="ui-aomc__dot" data-severity={severity} aria-hidden="true" />
                {SEVERITY_TEXT[severity]}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div
        ref={mapRef}
        className="ui-aomc__map"
        data-narrow={width && !wide ? "" : undefined}
        style={{ height: validConflicts.length ? (layout?.h ?? Math.max(height, 160)) : undefined }}
        data-lit={anyLit ? "" : undefined}
      >
        {layout ? (
          <>
            <svg className="ui-aomc__lines" width={width} height={layout.h} viewBox={`0 0 ${width} ${layout.h}`} aria-hidden="true">
              {layout.badges.map((badge) =>
                badge.conflict.sides.map((side) => {
                  const node = layout.placed.find((placed) => placed.node.personId === side.personId && placed.node.agentName === side.agentName)!;
                  const from = node.side === "left" ? node.x + layout.nodeW : node.x;
                  const bend = (badge.x - from) * 0.55;
                  return (
                    <path
                      key={`${badge.conflict.id}-${node.node.key}`}
                      d={`M${from} ${node.y} C${from + bend} ${node.y} ${badge.x - bend} ${badge.y} ${badge.x} ${badge.y}`}
                      pathLength={badge.conflict.severity === "low" ? undefined : 1}
                      className="ui-aomc__line"
                      data-severity={badge.conflict.severity}
                      data-lit={isLit(badge.conflict.id) ? "" : undefined}
                    />
                  );
                }),
              )}
            </svg>

            {layout.placed.map(({ node, x, y, side }, index) => {
              const person = peopleById.get(node.personId);
              const expanded = openKey === node.key;
              const busy = highlightId ? node.conflicts.includes(highlightId) : near === node.key;
              return (
                <button
                  key={node.key}
                  type="button"
                  className="ui-aomc__agent"
                  style={
                    {
                      left: x,
                      top: y,
                      width: layout.nodeW,
                      "--ui-aomc-m": node.color,
                      animationDelay: `${index * 40}ms`,
                    } as CSSProperties
                  }
                  data-key={`a:${node.key}`}
                  data-side={side}
                  data-lit={busy ? "" : undefined}
                  data-near={node.conflicts.some(isLit) ? "" : undefined}
                  aria-expanded={expanded}
                  aria-label={`${person?.name}’s ${node.agentName}, ${node.conflicts.length} ${node.conflicts.length === 1 ? "overlap" : "overlaps"}`}
                  onClick={() => {
                    if (conflictId) selectConflict(null);
                    setOpenAgent(expanded ? null : node.key);
                    selectPerson(expanded ? null : node.personId);
                  }}
                  onPointerEnter={() => setNear(node.key)}
                  onPointerLeave={() => setNear(null)}
                  onFocus={() => setNear(node.key)}
                  onBlur={() => setNear(null)}
                >
                  <Mark id={node.key} busy={busy} />
                  <span className="ui-aomc__who" dir="auto">{firstName(person?.name ?? "")}</span>
                  <span className="ui-aomc__tool">
                    {logoFor(node.harness)}
                    <span dir="auto">{node.agentName}</span>
                  </span>
                </button>
              );
            })}

            {layout.badges.map((badge, index) => {
              const expanded = conflictId === badge.conflict.id;
              return (
                <button
                  key={badge.conflict.id}
                  type="button"
                  className="ui-aomc__badge"
                  style={
                    {
                      left: wide ? badge.x : undefined,
                      right: wide ? undefined : 0,
                      top: badge.y,
                      maxWidth: layout.badgeMax,
                      animationDelay: `${160 + index * 50}ms`,
                    } as CSSProperties
                  }
                  data-end={wide ? undefined : ""}
                  data-severity={badge.conflict.severity}
                  data-key={`c:${badge.conflict.id}`}
                  data-lit={isLit(badge.conflict.id) ? "" : undefined}
                  aria-expanded={expanded}
                  aria-label={`${badge.conflict.label} – ${badge.conflict.title}`}
                  onClick={() => {
                    if (openKey) {
                      setOpenAgent(null);
                      selectPerson(null);
                    }
                    selectConflict(expanded ? null : badge.conflict.id);
                  }}
                  onPointerEnter={() => highlightConflict(badge.conflict.id)}
                  onPointerLeave={() => highlightConflict(null)}
                  onFocus={() => highlightConflict(badge.conflict.id)}
                  onBlur={() => highlightConflict(null)}
                >
                  <span dir="auto">{badge.conflict.label}</span>
                </button>
              );
            })}

            {(() => {
              if (!layout) return null;
              const popWidth = Math.min(272, width);
              const place = (x: number, y: number, gap: number) => {
                const fitsBelow = y + gap + popHeight <= layout.h + 40;
                const fitsAbove = y - gap - popHeight >= -34;
                const up = !fitsBelow && (fitsAbove || y > layout.h / 2);
                return {
                  left: Math.min(width - popWidth, Math.max(0, x)),
                  top: up ? y - gap : y + gap,
                  width: popWidth,
                  up,
                };
              };

              const agent = openKey ? layout.placed.find((placed) => placed.node.key === openKey) : undefined;
              if (agent) {
                const person = peopleById.get(agent.node.personId);
                const spot = place(agent.side === "left" ? agent.x : agent.x + layout.nodeW - popWidth, agent.y, 22);
                const overlaps = validConflicts.filter((conflict) => agent.node.conflicts.includes(conflict.id));
                return (
                  <div
                    ref={popRef}
                    className="ui-aomc__pop"
                    style={{ left: spot.left, top: spot.top, width: spot.width }}
                    data-up={spot.up ? "" : undefined}
                    role="group"
                    aria-label={`${person?.name}’s ${agent.node.agentName}`}
                  >
                    <div className="ui-aomc__pop-head" style={{ "--ui-aomc-m": agent.node.color } as CSSProperties}>
                      <Mark id={agent.node.key} />
                      <span className="ui-aomc__pop-name">
                        <b dir="auto">{person?.name}</b>
                        <span className="ui-aomc__tool">
                          {logoFor(agent.node.harness)}
                          <span dir="auto">{agent.node.agentName}</span>
                        </span>
                      </span>
                    </div>
                    {person?.note ? <p className="ui-aomc__pop-text" dir="auto">{person.note}</p> : null}
                    <ul className="ui-aomc__pop-list" aria-label="Overlaps">
                      {overlaps.map((conflict) => (
                        <li key={conflict.id}>
                          <span className="ui-aomc__chip" data-severity={conflict.severity}>{conflict.label}</span>
                          <span dir="auto">{conflict.title}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              }

              const badge = conflictId ? layout.badges.find((item) => item.conflict.id === conflictId) : undefined;
              if (badge) {
                const spot = place(wide ? badge.x - popWidth / 2 : width - popWidth, badge.y, 17);
                return (
                  <div
                    ref={popRef}
                    className="ui-aomc__pop"
                    style={{ left: spot.left, top: spot.top, width: spot.width }}
                    data-up={spot.up ? "" : undefined}
                    role="group"
                    aria-label={badge.conflict.label}
                  >
                    <div className="ui-aomc__pop-head">
                      <span className="ui-aomc__chip" data-severity={badge.conflict.severity}>{badge.conflict.label}</span>
                      <span className="ui-aomc__pop-sev">{SEVERITY_TEXT[badge.conflict.severity]}</span>
                    </div>
                    <p className="ui-aomc__pop-text ui-aomc__pop-text--ink" dir="auto">{badge.conflict.title}</p>
                    <ul className="ui-aomc__pop-list ui-aomc__pop-list--agents" aria-label="Agents">
                      {badge.conflict.sides.map((side) => {
                        const node = nodeFor(side);
                        const person = peopleById.get(side.personId);
                        return (
                          <li key={node?.key} style={{ "--ui-aomc-m": node?.color } as CSSProperties}>
                            <Mark id={node?.key ?? ""} />
                            <b dir="auto">{firstName(person?.name ?? "")}</b>
                            <span className="ui-aomc__tool">
                              {logoFor(node?.harness)}
                              <span dir="auto">{side.agentName}</span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              }
              return null;
            })()}
          </>
        ) : null}

        {validConflicts.length ? null : (
          <p className="ui-aomc__empty">No overlaps right now – everyone’s agents are in sync.</p>
        )}
      </div>

      {validConflicts.length && inSync.length ? (
        <p className="ui-aomc__sync">
          <Mark id="person" full />
          <span>
            {inSync.length > 3
              ? `${formatList(inSync.slice(0, 2).map((person) => firstName(person.name)))} and ${inSync.length - 2} more`
              : formatList(inSync.map((person) => firstName(person.name)))}
            {` `}
            {inSync.length === 1 ? "is" : "are"} in sync
          </span>
        </p>
      ) : null}
    </section>
  );
}

export default AgentOverlapMap;

/* The original stylesheet, inlined so the component stays a single file. */
const css = `.ui-aomc{--ui-aomc-card: var(--aui-surface, #ffffff);--ui-aomc-strong: var(--aui-ink, #000000);--ui-aomc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88));--ui-aomc-text: var(--aui-muted, rgba(0, 0, 0, 0.61));--ui-aomc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45));--ui-aomc-line: var(--aui-border, rgba(0, 0, 0, 0.06));--ui-aomc-fill: rgba(0, 0, 0, 0.04);--ui-aomc-agent: rgba(0, 96, 226, 0.78);--ui-aomc-high: #e5484d;--ui-aomc-high-fg: #d72400da;--ui-aomc-high-bg: #f52b0018;--ui-aomc-medium: #e8a200;--ui-aomc-medium-fg: var(--aui-warning, #b25e00);--ui-aomc-medium-bg: #ff9c0029;--ui-aomc-low: rgba(0, 0, 0, 0.3);--ui-aomc-low-fg: rgba(0, 0, 0, 0.61);--ui-aomc-low-bg: rgba(0, 0, 0, 0.05);--ui-aomc-focus: rgba(0, 96, 226, 0.7);--ui-aomc-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.06), 0 14px 32px -8px rgba(0, 0, 0, 0.18);--ui-aomc-shadow: 0 0 0 0.5px var(--aui-border, rgba(0, 0, 0, 0.06)), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-aomc-shadow-on: 0 0 0 0.5px rgba(0, 0, 0, 0.14), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 2px 4px 0 rgba(0, 0, 0, 0.06);--ui-aomc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);position: relative;box-sizing: border-box;display: grid;gap: 4px;width: 100%;padding: 16px 18px 14px;border-radius: calc(var(--aui-radius-lg, 10px) + 4px);background: var(--aui-surface, var(--ui-aomc-card));box-shadow: var(--aui-shadow-card, var(--ui-aomc-shadow));font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-size: 13px;line-height: 20px;letter-spacing: -0.15px;color: var(--ui-aomc-text);text-align: left;-webkit-font-smoothing: antialiased}.ui-aomc *, .ui-aomc *::before, .ui-aomc *::after{box-sizing: border-box}.ui-aomc b{font-weight: 500;color: var(--ui-aomc-strong)}.ui-aomc button{font: inherit;letter-spacing: inherit}.ui-aomc__head{display: flex;flex-wrap: wrap;align-items: center;justify-content: space-between;gap: 4px 16px;min-width: 0}.ui-aomc__title{display: inline-flex;align-items: center;gap: 8px;min-width: 0}.ui-aomc__title > b{overflow: hidden;text-overflow: ellipsis;white-space: nowrap}.ui-aomc__count{flex: none;min-width: 18px;height: 18px;padding: 0 5px;border-radius: 4px;background: var(--ui-aomc-fill);font-size: 11px;font-weight: 500;line-height: 18px;color: var(--ui-aomc-text);text-align: center;font-variant-numeric: tabular-nums}.ui-aomc__legend{display: flex;flex-wrap: wrap;gap: 2px 12px;margin: 0;padding: 0;list-style: none;font-size: 12px;line-height: 16px;color: var(--ui-aomc-muted)}.ui-aomc__legend > li{display: inline-flex;align-items: center;gap: 6px;white-space: nowrap}.ui-aomc__dot{flex: none;width: 6px;height: 6px;border-radius: 50%;background: var(--ui-aomc-c)}.ui-aomc [data-severity="high"]{--ui-aomc-c: var(--ui-aomc-high);--ui-aomc-fg: var(--ui-aomc-high-fg);--ui-aomc-bg: var(--ui-aomc-high-bg)}.ui-aomc [data-severity="medium"]{--ui-aomc-c: var(--ui-aomc-medium);--ui-aomc-fg: var(--ui-aomc-medium-fg);--ui-aomc-bg: var(--ui-aomc-medium-bg)}.ui-aomc [data-severity="low"]{--ui-aomc-c: var(--ui-aomc-low);--ui-aomc-fg: var(--ui-aomc-low-fg);--ui-aomc-bg: var(--ui-aomc-low-bg)}.ui-aomc__map{position: relative;min-width: 0}.ui-aomc__lines{position: absolute;inset: 0;overflow: visible}.ui-aomc__line{fill: none;stroke: color-mix(in srgb, var(--ui-aomc-c) 32%, transparent);stroke-width: 1.25;stroke-linecap: round;transition: stroke 280ms ease, opacity 280ms ease}.ui-aomc__line[pathLength]{stroke-dasharray: 1;animation: ui-aomc-draw 720ms var(--ui-aomc-ease) 120ms backwards}.ui-aomc__line[data-severity="low"]{stroke-dasharray: 3 4;animation: ui-aomc-fade 480ms ease 200ms backwards}.ui-aomc__line[data-lit]{stroke: var(--ui-aomc-c)}.ui-aomc__agent{position: absolute;z-index: 1;display: flex;align-items: center;gap: 8px;height: 32px;margin: 0;padding: 0 10px 0 8px;border: 0;border-radius: 8px;background: var(--ui-aomc-card);box-shadow: var(--ui-aomc-shadow);color: var(--ui-aomc-ink);font-size: 13px;line-height: 20px;white-space: nowrap;cursor: pointer;transform: translateY(-50%);transition: box-shadow 200ms ease, background-color 200ms ease, opacity 280ms ease;animation: ui-aomc-fade 360ms ease backwards;-webkit-tap-highlight-color: transparent}.ui-aomc__agent:hover, .ui-aomc__agent[data-lit]{box-shadow: var(--ui-aomc-shadow-on)}.ui-aomc__agent[aria-expanded="true"]{background: color-mix(in srgb, var(--ui-aomc-ink) 4%, var(--ui-aomc-card))}.ui-aomc__agent:focus-visible{outline: 2px solid var(--ui-aomc-focus);outline-offset: 2px}.ui-aomc__who{flex: none;max-width: 50%;overflow: hidden;font-weight: 500;text-overflow: ellipsis}.ui-aomc__tool{display: flex;align-items: center;gap: 5px;min-width: 0;color: var(--ui-aomc-muted)}.ui-aomc__tool > span[dir]{min-width: 0;overflow: hidden;text-overflow: ellipsis}.ui-aomc__map[data-narrow] .ui-aomc__agent .ui-aomc__tool > span[dir]{display: none}.ui-aomc__map[data-narrow] .ui-aomc__who{max-width: none;flex: 0 1 auto;min-width: 0}.ui-aomc__map[data-narrow] .ui-aomc__agent .ui-aomc__tool:has(.ui-aomc__logo){flex: none;margin-left: auto}.ui-aomc__logo{display: grid;flex: none;place-items: center;width: 14px;height: 14px}.ui-aomc__logo > svg, .ui-aomc__logo > img{display: block;width: 14px;height: 14px}.ui-aomc__mark{--ui-aomc-mc: var(--ui-aomc-m, var(--ui-aomc-agent));display: grid;flex: none;grid-template-columns: repeat(3, 3px);grid-auto-rows: 3px;gap: 1.5px;place-content: center;width: 16px;height: 16px}.ui-aomc__mark i{border-radius: 0.75px;background: var(--ui-aomc-mc);opacity: 0;transition: opacity 240ms ease}.ui-aomc__mark i[data-on]{opacity: 1}.ui-aomc__mark[data-full] i{background: var(--ui-aomc-ink)}.ui-aomc__mark[data-busy] i{animation: ui-aomc-pixel 1.2s ease-in-out infinite both}.ui-aomc__mark[data-busy] i:not([data-on]){opacity: 0.16}.ui-aomc__badge{position: absolute;z-index: 2;display: inline-flex;align-items: center;height: 22px;margin: 0;padding: 0 8px;border: 0;border-radius: calc(var(--aui-radius-sm, 5px) + 1px);background: linear-gradient(var(--ui-aomc-bg), var(--ui-aomc-bg)), var(--ui-aomc-card);color: var(--ui-aomc-fg);font-size: 12px;font-weight: 500;line-height: 16px;white-space: nowrap;cursor: pointer;transform: translate(-50%, -50%);transition: box-shadow 200ms ease, opacity 280ms ease;animation: ui-aomc-in 360ms var(--ui-aomc-ease) backwards;-webkit-tap-highlight-color: transparent}.ui-aomc__badge[data-end]{transform: translateY(-50%);transform-origin: right center;animation-name: ui-aomc-in-end}.ui-aomc__badge > span{min-width: 0;overflow: hidden;text-overflow: ellipsis}.ui-aomc__badge[data-lit]{--ui-aomc-bg: color-mix(in srgb, var(--ui-aomc-c) 22%, transparent);box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ui-aomc-c) 60%, transparent)}.ui-aomc__map[data-lit] .ui-aomc__badge:not([data-lit]), .ui-aomc__map[data-lit] .ui-aomc__agent:not([data-near]){opacity: 0.4}.ui-aomc__badge[aria-expanded="true"]{box-shadow: inset 0 0 0 1px var(--ui-aomc-c)}.ui-aomc__badge:focus-visible{outline: 2px solid var(--ui-aomc-focus);outline-offset: 2px}.ui-aomc__badge[data-severity="high"]::after{content: "";position: absolute;inset: 0;border-radius: inherit;pointer-events: none;animation: ui-aomc-pulse 2.4s ease-in-out infinite}.ui-aomc__empty{margin: 0;padding: 28px 12px 18px;font-size: 13px;color: var(--ui-aomc-muted);text-align: center}.ui-aomc__sync{display: flex;align-items: center;gap: 8px;min-width: 0;margin: 0;padding-top: 10px;border-top: 0.5px solid var(--ui-aomc-line);font-size: 12px;line-height: 16px;color: var(--ui-aomc-muted)}.ui-aomc__sync > span{min-width: 0;overflow: hidden;text-overflow: ellipsis;white-space: nowrap}.ui-aomc__sync .ui-aomc__mark{opacity: 0.4}.ui-aomc__pop{position: absolute;z-index: 6;display: grid;gap: 8px;padding: 10px 12px 12px;border-radius: 10px;background: var(--ui-aomc-card);box-shadow: var(--ui-aomc-pop);font-size: 12px;line-height: 16px;color: var(--ui-aomc-text);white-space: normal;animation: ui-aomc-pop 200ms var(--ui-aomc-ease) both}.ui-aomc__pop[data-up]{transform: translateY(-100%);animation-name: ui-aomc-pop-up}.ui-aomc__pop-head{display: flex;align-items: center;gap: 8px;min-width: 0}.ui-aomc__pop-name{display: grid;min-width: 0;font-size: 13px;line-height: 18px}.ui-aomc__pop-name > b{overflow: hidden;text-overflow: ellipsis;white-space: nowrap}.ui-aomc__pop-name .ui-aomc__tool{font-size: 12px;line-height: 16px}.ui-aomc__pop-head > .ui-aomc__chip{flex: 0 1 auto;min-width: 0;overflow: hidden;text-overflow: ellipsis}.ui-aomc__pop-sev{flex: none;margin-left: auto;color: var(--ui-aomc-muted);white-space: nowrap}.ui-aomc__pop-text{margin: 0;overflow-wrap: anywhere}.ui-aomc__pop-text--ink{font-size: 13px;line-height: 18px;color: var(--ui-aomc-ink)}.ui-aomc__pop-list{display: grid;gap: 6px;margin: 0;padding: 8px 0 0;border-top: 0.5px solid var(--ui-aomc-line);list-style: none}.ui-aomc__pop-list > li{display: flex;align-items: flex-start;gap: 8px;min-width: 0}.ui-aomc__pop-list > li > span[dir]{display: -webkit-box;min-width: 0;overflow: hidden;-webkit-box-orient: vertical;-webkit-line-clamp: 2;overflow-wrap: anywhere}.ui-aomc__pop-list--agents > li{align-items: center;font-size: 13px;line-height: 18px}.ui-aomc__pop-list--agents > li > b{flex: none;max-width: 40%;overflow: hidden;text-overflow: ellipsis;white-space: nowrap}.ui-aomc__pop-list--agents .ui-aomc__tool > span[dir]{overflow: hidden;text-overflow: ellipsis;white-space: nowrap}.ui-aomc__chip{flex: none;display: inline-flex;align-items: center;height: 18px;padding: 0 6px;border-radius: 4px;background: var(--ui-aomc-bg);color: var(--ui-aomc-fg);font-size: 11px;font-weight: 500;line-height: 16px;white-space: nowrap}@keyframes ui-aomc-in{from{opacity: 0;transform: translate(-50%, -50%) scale(0.9)}}@keyframes ui-aomc-in-end{from{opacity: 0;transform: translateY(-50%) scale(0.9)}}@keyframes ui-aomc-fade{from{opacity: 0}}@keyframes ui-aomc-pop{from{opacity: 0;transform: translateY(-4px) scale(0.98)}}@keyframes ui-aomc-pop-up{from{opacity: 0;transform: translateY(calc(-100% + 4px)) scale(0.98)}}@keyframes ui-aomc-draw{from{stroke-dashoffset: 1}to{stroke-dashoffset: 0}}@keyframes ui-aomc-pixel{0%, 100%{opacity: 1}50%{opacity: 0.2}}@keyframes ui-aomc-pulse{0%, 100%{box-shadow: 0 0 0 0 color-mix(in srgb, var(--ui-aomc-c) 40%, transparent)}50%{box-shadow: 0 0 0 4px color-mix(in srgb, var(--ui-aomc-c) 0%, transparent)}}@media (pointer: coarse){.ui-aomc__badge{height: 26px}}@media (prefers-reduced-motion: reduce){.ui-aomc *, .ui-aomc *::before, .ui-aomc *::after{animation: none !important;transition: none !important}}:where(.dark, [data-theme="dark"]) .ui-aomc{--ui-aomc-card: var(--aui-surface, #1c1c1e);--ui-aomc-strong: var(--aui-ink, #ffffff);--ui-aomc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9));--ui-aomc-text: var(--aui-muted, rgba(255, 255, 255, 0.62));--ui-aomc-muted: var(--aui-muted, rgba(255, 255, 255, 0.46));--ui-aomc-line: var(--aui-border, rgba(255, 255, 255, 0.1));--ui-aomc-fill: rgba(255, 255, 255, 0.07);--ui-aomc-agent: rgba(77, 141, 255, 0.85);--ui-aomc-high: #ff6369;--ui-aomc-high-fg: #ff8f8a;--ui-aomc-high-bg: rgba(255, 90, 80, 0.16);--ui-aomc-medium: #e6c24d;--ui-aomc-medium-fg: #ffb35c;--ui-aomc-medium-bg: rgba(255, 170, 60, 0.16);--ui-aomc-low: rgba(255, 255, 255, 0.34);--ui-aomc-low-fg: rgba(255, 255, 255, 0.7);--ui-aomc-low-bg: rgba(255, 255, 255, 0.08);--ui-aomc-focus: rgba(77, 141, 255, 0.8);--ui-aomc-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.4), 0 14px 32px -8px rgba(0, 0, 0, 0.6);--ui-aomc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);--ui-aomc-shadow-on: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 3px rgba(0, 0, 0, 0.5)}`;
