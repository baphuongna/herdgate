/* Adapted from Affect UI (blocks/agent-gallery-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type GalleryItem = {
  id: string;
  name: string;
  description: string;
  colors: [string, string];
  trigger?: string;
  steps?: string[];
  skills?: string[];
  guardrail?: string;
};

export type AgentGalleryProps = {
  title?: string;
  subtitle?: string;
  items?: GalleryItem[];
  defaultIndex?: number;
  className?: string;
};

const defaultItems: GalleryItem[] = [
  { id: "triage", name: "Support triage", description: "Sorts new tickets by urgency and routes them to the right team.", colors: ["#a651f0", "#e9dafa"], trigger: "Ticket created", steps: ["Read the ticket and detect the product area.", "Set priority from customer plan and sentiment.", "Assign the team and post a summary in the thread."], skills: ["Classify ticket", "Summarize thread"], guardrail: "Cannot close tickets" },
  { id: "enrich", name: "Lead enrichment", description: "Fills in company data for every new lead before sales picks it up.", colors: ["#4fb0fe", "#c7e6ff"], trigger: "Lead added", steps: ["Look up the company by email domain.", "Add size, industry and location to the record.", "Score the lead and notify the owner above 80."], skills: ["Find company", "Score lead"], guardrail: "Cannot change lead owner" },
  { id: "recap", name: "Meeting recap", description: "Turns call transcripts into notes, decisions and next steps.", colors: ["#ee3e9e", "#fad0e7"], trigger: "Call ended", steps: ["Pull the transcript from the recording.", "Write a short recap with decisions and owners.", "Create follow-up tasks and share the notes."], skills: ["Write recap", "Create tasks"], guardrail: "Cannot email external guests" },
  { id: "churn", name: "Churn watch", description: "Spots accounts that go quiet and suggests a save play.", colors: ["#f28a2e", "#fed7aa"], trigger: "Usage drops 30%", steps: ["Compare weekly usage against the last quarter.", "Check open tickets and recent NPS answers.", "Draft a check-in for the account manager."], skills: ["Read usage", "Draft check-in"], guardrail: "Cannot offer discounts" },
  { id: "onboard", name: "Onboarding coach", description: "Guides new customers through setup and nudges when they get stuck.", colors: ["#13b3a0", "#d6f1ee"], trigger: "Workspace created", steps: ["Send a welcome note with the first three steps.", "Watch for steps that stay open for two days.", "Offer a short call when setup stalls."], skills: ["Send nudge", "Book call"], guardrail: "Cannot change billing" },
  { id: "review", name: "Content review", description: "Checks drafts for tone, claims and brand terms before they ship.", colors: ["#4fb0fe", "#e0f1ff"], trigger: "Draft submitted", steps: ["Check tone against the brand guide.", "Flag claims that need a source.", "Suggest fixes inline and tag the author."], skills: ["Check tone", "Flag claims"], guardrail: "Cannot publish" },
  { id: "release", name: "Release notes", description: "Writes customer-facing notes from merged pull requests.", colors: ["#a651f0", "#e6d4fa"], trigger: "Release tagged", steps: ["Collect merged pull requests since the last tag.", "Group them into features, fixes and changes.", "Draft notes in plain language for review."], skills: ["Group changes", "Write notes"], guardrail: "Cannot post without review" },
];

const hash = (s: string) => [...s].reduce((e, t) => (e * 31 + t.charCodeAt(0)) % 997, 7);

const icons = {
  note: "M5 6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-4 3v-3h-.5A.5.5 0 0 1 5 15.5Z",
  chart: "M6 18V11M10 18V7M14 18v-5M18 18V9",
  file: "M8 3.5h6l4 4v12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1ZM14 3.5v4h4",
  plug: "M9 4v4M15 4v4M7 8h10v3a5 5 0 0 1-10 0V8ZM12 16v4",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.5-4.5",
  clip: "m15.5 7.5-6.4 6.4a1.8 1.8 0 0 0 2.5 2.5l6.7-6.7a3.5 3.5 0 0 0-5-5l-6.9 6.9a5.2 5.2 0 0 0 7.4 7.4l6-6",
  sync: "M19 12a7 7 0 0 1-12.3 4.6M5 12a7 7 0 0 1 12.3-4.6M17.5 4v3.5H14M6.5 20v-3.5H10",
  filter: "M5 7h14M8 12h8M11 17h2",
  plus: "M12 5v14M5 12h14",
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? "")
    .join("")
    .toUpperCase();
}

function Sparkline({ n }: { n: number }) {
  const pts = Array.from({ length: 10 }, (_, i) => [i * 8, 15 - ((n * (i + 5) * 7 + i * 3) % 13)] as [number, number]);
  const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg className="ui-agc__spark" viewBox="-2 -2 78 20" aria-hidden="true">
      <path d={path} />
      <circle cx={lx} cy={ly} r="2.2" />
    </svg>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="ui-agc__avatar" aria-hidden="true">
      {initials(name)}
    </span>
  );
}

function Screen({ item, hidden }: { item: GalleryItem; hidden: boolean }) {
  const n = hash(item.id);
  const steps = (item.steps ?? []).filter(Boolean);
  const kpis: [string, string][] = [
    ["Runs", `${40 + (n % 160)}`],
    ["Success", `${94 + (n % 6)}%`],
    ["Time saved", `${(2 + (n % 70) / 10).toFixed(1)}h`],
    ["Escalated", `${1 + (n % 7)}`],
  ];
  return (
    <div className="ui-agc__screen" aria-label={`${item.name} workspace`} aria-hidden={hidden || undefined} inert={hidden || undefined}>
      <div className="ui-agc__bar">
        <span className="ui-agc__brand" aria-hidden="true" />
        <span className="ui-agc__switch">
          <span className="ui-agc__mark" aria-hidden="true" />
          <span className="ui-agc__switch-name" title={item.name}>
            {item.name}
          </span>
          <Icon d="m8 10 4-4 4 4M8 14l4 4 4-4" />
        </span>
        <span className="ui-agc__new">
          <Icon d={icons.plus} />
          New agent
        </span>
        <Avatar name="Lena Hart" />
      </div>
      <div className="ui-agc__page">
        <div className="ui-agc__hero">
          <span className="ui-agc__logo" aria-hidden="true" />
          <span className="ui-agc__sync">
            3m ago
            <Icon d={icons.sync} />
          </span>
        </div>
        <h3>{item.name}</h3>
        <p className="ui-agc__sub" title={item.trigger ? `Triggered by “${item.trigger}”` : undefined}>
          {item.trigger ? (
            <>
              Triggered by “{item.trigger}” ·{" "}
            </>
          ) : null}
          Owner Lena Hart
        </p>
        <div className="ui-agc__kpis">
          {kpis.map(([label, value], i) => (
            <div key={label}>
              <span>{label}</span>
              <b>{value}</b>
              <Sparkline n={n + i * 13} />
            </div>
          ))}
        </div>
        <div className="ui-agc__tabs">
          <span>Runs</span>
          <span>Tools</span>
          <span data-active="">Context</span>
          <span>Settings</span>
        </div>
        <h4>Agent context</h4>
        <p className="ui-agc__hint">Goals, files and rules the agent uses on every run.</p>
        <div className="ui-agc__toolbar">
          <span className="ui-agc__search">
            <Icon d={icons.search} />
            Search context…
          </span>
          <span className="ui-agc__filter">
            <Icon d={icons.filter} />
            All
          </span>
        </div>
        <ol className="ui-agc__feed">
          <li className="ui-agc__compose">
            <Avatar name="Lena Hart" />
            <div className="ui-agc__box">
              <span title={item.guardrail ? `Add context, e.g. “${item.guardrail}”` : undefined}>
                {item.guardrail ? (
                  <>
                    Add context, e.g. “{item.guardrail}”
                  </>
                ) : (
                  "Add context…"
                )}
              </span>
              <span className="ui-agc__box-foot">
                <Icon d={icons.clip} />
                <b>Add context</b>
              </span>
            </div>
          </li>
          {steps[0] && (
            <li>
              <span className="ui-agc__dot">
                <Icon d={icons.note} />
              </span>
              <div>
                <p className="ui-agc__line">
                  <Avatar name="Jonas Weber" />
                  <b>Jonas Weber</b> added context · today
                </p>
                <p className="ui-agc__card">{steps[0]}</p>
              </div>
            </li>
          )}
          <li>
            <span className="ui-agc__dot">
              <Icon d={icons.chart} />
            </span>
            <p className="ui-agc__line">
              <Avatar name="Mara Lindqvist" />
              <b>Mara Lindqvist</b> generated a <u>Weekly summary</u> · 1d ago
            </p>
          </li>
          <li>
            <span className="ui-agc__dot">
              <Icon d={icons.file} />
            </span>
            <p className="ui-agc__line">
              <Avatar name="Mara Lindqvist" />
              <b>Mara Lindqvist</b> added <u>playbook.pdf</u>
              <i className="ui-agc__ext" data-kind="pdf">
                PDF
              </i>{" "}
              and <u>accounts.csv</u>
              <i className="ui-agc__ext" data-kind="csv">
                CSV
              </i>{" "}
              · 2d ago
            </p>
          </li>
          {steps.length > 1 && (
            <li>
              <span className="ui-agc__dot">
                <Icon d={icons.note} />
              </span>
              <div>
                <p className="ui-agc__line">
                  <Avatar name="Jonas Weber" />
                  <b>Jonas Weber</b> added context · 2d ago
                </p>
                <p className="ui-agc__card">{steps.slice(1).join(" ")}</p>
              </div>
            </li>
          )}
          <li>
            <span className="ui-agc__dot ui-agc__dot--app">
              <Icon d={icons.plug} />
            </span>
            <p className="ui-agc__line">
              Connected <u>Slack</u> and <u>HubSpot</u> · 3d ago
            </p>
          </li>
        </ol>
      </div>
    </div>
  );
}

export function AgentGallery({
  title = "Agents that run your playbook",
  subtitle = "Give each agent its steps, tools and limits – then let it work inside the tools your team already uses.",
  items = defaultItems,
  defaultIndex,
  className,
}: AgentGalleryProps) {
  const count = items.length;
  const initial = defaultIndex !== undefined && defaultIndex >= 0 && defaultIndex < count ? defaultIndex : Math.floor(count / 2);
  const [pos, setPos] = useState(count + initial);
  const [snap, setSnap] = useState(false);

  useEffect(() => {
    if (!count || (pos >= count && pos < 2 * count)) return;
    const t = window.setTimeout(() => {
      setSnap(true);
      setPos((p) => (p < count ? p + count : p - count));
    }, 660);
    return () => window.clearTimeout(t);
  }, [pos, count]);

  useEffect(() => {
    if (!snap) return;
    let raf = 0;
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => setSnap(false));
    });
    return () => cancelAnimationFrame(raf);
  }, [snap]);

  const clamp = (e: number) => Math.max(0, Math.min(3 * count - 1, e));
  const openIndex = count ? (pos % count + count) % count : 0;
  const openItem = count ? items[openIndex] : undefined;
  const trackItems = [...items, ...items, ...items];

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setPos((p) => clamp(p + 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setPos((p) => clamp(p - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setPos((p) => clamp(p - openIndex));
    } else if (e.key === "End") {
      e.preventDefault();
      setPos((p) => clamp(p - openIndex + count - 1));
    }
  };

  if (!openItem) {
    return (
      <section className={["ui-agc", className].filter(Boolean).join(" ")} aria-label={title}>
        <header className="ui-agc__head">
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </header>
        <p className="ui-agc__empty">No agents yet.</p>
      </section>
    );
  }

  return (
    <section className={["ui-agc", className].filter(Boolean).join(" ")} aria-roledescription="carousel" aria-label={title}>
      <header className="ui-agc__head">
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </header>
      <div
        className="ui-agc__viewport"
        role="group"
        aria-label={`Agents, ${openIndex + 1} of ${count} – use the arrow keys to switch`}
        tabIndex={count > 1 ? 0 : undefined}
        onKeyDown={count > 1 ? onKeyDown : undefined}
      >
        <div className="ui-agc__track" data-snap={snap ? "" : undefined} style={{ "--pos": pos } as React.CSSProperties}>
          {trackItems.map((item, t) => {
            const isOpen = t === pos;
            const distance = Math.abs(t - pos);
            return (
              <div
                key={t}
                className="ui-agc__panel"
                data-open={isOpen ? "" : undefined}
                data-far={distance >= 2 ? "" : undefined}
                style={{ "--a": item.colors[0], "--b": item.colors[1] } as React.CSSProperties}
                aria-hidden={distance > 3 || undefined}
              >
                <span className="ui-agc__art" aria-hidden="true" />
                {distance <= 3 && <Screen item={item} hidden={!isOpen} />}
                {!isOpen && (
                  <button
                    type="button"
                    className="ui-agc__pick"
                    aria-label={`Show ${item.name}`}
                    title={item.name}
                    tabIndex={-1}
                    onClick={() => setPos(clamp(t))}
                  >
                    <span className="ui-agc__label">{item.name}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="ui-agc__foot">
        <p
          className="ui-agc__caption"
          aria-live="polite"
          title={`${openItem.name}. ${openItem.description}`}
          key={`${openIndex}-${openItem.id}`}
        >
          <b>{openItem.name}.</b> {openItem.description}
        </p>
        <div className="ui-agc__arrows" hidden={count < 2}>
          <button type="button" aria-label="Previous agent" onClick={() => setPos((p) => clamp(p - 1))}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 6s-6 4.42-6 6 6 6 6 6" />
            </svg>
          </button>
          <button type="button" aria-label="Next agent" onClick={() => setPos((p) => clamp(p + 1))}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6s6 4.42 6 6-6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}