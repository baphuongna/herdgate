/*
 * Kit recipe 48 — the Lab (Insights, blueprint §13.6): a card per shelf entry that loads the
 * vendor demo when it scrolls into view, marked "Sample data", and contains its own failure.
 * Plus the few visual items that need props, given small herdview-flavoured sample props here.
 */
import { Component, useEffect, useRef, useState, type ComponentType, type ErrorInfo, type ReactNode } from "react";
import { CoverFlow } from "@confluence/illustrations/cover-flow/index";
import "@confluence/illustrations/cover-flow/index.css";
import { ModelOrbit } from "@confluence/illustrations/model-orbit/index";
import "@confluence/illustrations/model-orbit/index.css";
import { TeamInvite } from "@confluence/illustrations/team-invite/index";
import "@confluence/illustrations/team-invite/index.css";
import { AgentTeam } from "@confluence/illustrations/agent-team/index";
import "@confluence/illustrations/agent-team/index.css";
import { LogoMarquee } from "@confluence/blocks/logo-marquee/index";
import "@confluence/blocks/logo-marquee/index.css";
import { TestimonialWall } from "@confluence/blocks/testimonial-wall/index";
import "@confluence/blocks/testimonial-wall/index.css";
import type { ShelfEntry } from "./shelf.ts";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

class CardBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  override state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: errorText(error) };
  }
  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Insights lab card failed", error, info.componentStack);
  }
  override render(): ReactNode {
    if (this.state.error === null) return this.props.children;
    return <p className="hv-lab-card__error" role="alert">This sample could not render: {this.state.error}</p>;
  }
}

/** Resolves once the element is within 300 px of the viewport; stays true after. */
function useNearViewport<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setNear(true);
    }, { rootMargin: "300px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [near]);
  return [ref, near];
}

type LoadState = { phase: "idle" | "loading" } | { phase: "ready"; Component: ComponentType<Record<string, unknown>> } | { phase: "failed"; message: string };

function useShelfComponent(entry: ShelfEntry, active: boolean): LoadState {
  const [state, setState] = useState<LoadState>({ phase: "idle" });
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setState({ phase: "loading" });
    Promise.all([entry.load(), entry.css?.(), import("@/catalog.css")])
      .then(([mod]) => {
        const Found = mod[entry.exportName];
        if (typeof Found !== "function") throw new Error(`No renderable export named ${entry.exportName}.`);
        if (!cancelled) setState({ phase: "ready", Component: Found as ComponentType<Record<string, unknown>> });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ phase: "failed", message: errorText(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [active, entry]);
  return state;
}

export function SampleBadge() {
  return <span className="hv-lab-badge" title="This card shows the component's own sample data, not your panes.">Sample data</span>;
}

/** One shelf entry: title, catalog link, and the live demo once the card is near the viewport. */
export function ShelfCard({ entry, catalogHref }: { entry: ShelfEntry; catalogHref?: string }) {
  const [ref, near] = useNearViewport<HTMLElement>();
  const state = useShelfComponent(entry, near);
  return (
    <article ref={ref} className="hv-lab-card" data-shelf={entry.key} aria-label={entry.title}>
      <header className="hv-lab-card__head">
        <h4 className="hv-lab-card__title">{entry.title}</h4>
        <SampleBadge />
        {catalogHref && <a className="hv-lab-card__link" href={catalogHref}>In the catalog</a>}
      </header>
      <div className="hv-lab-card__body" data-hv-demo="">
        {state.phase === "ready" ? (
          <CardBoundary><state.Component {...entry.sample} /></CardBoundary>
        ) : state.phase === "failed" ? (
          <p className="hv-lab-card__error" role="alert">This sample could not load: {state.message}</p>
        ) : (
          <div className="hv-lab-card__placeholder" aria-busy={state.phase === "loading"}>{state.phase === "loading" ? "Loading sample…" : ""}</div>
        )}
      </div>
    </article>
  );
}

/** A plain coloured square with initials, as an image URL: the sample avatars need a `src`. */
export function initialsImage(text: string, hue: number): string {
  const initials = text.split(/\s+/).map((word) => word.charAt(0)).join("").slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="hsl(${hue} 55% 45%)"/>`
    + `<text x="50%" y="54%" font-family="sans-serif" font-size="26" fill="#fff" text-anchor="middle" dominant-baseline="middle">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const glyph = (letter: string, hue: number) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill={`hsl(${hue} 60% 45%)`} /><text x="12" y="16" fontSize="12" fill="#fff" textAnchor="middle">{letter}</text></svg>
);

const AGENTS = [
  { name: "Claude", hue: 20 },
  { name: "Codex", hue: 210 },
  { name: "Gemini", hue: 260 },
  { name: "Pi", hue: 140 },
  { name: "Aider", hue: 45 },
] as const;

/** The visual items that need props, with small sample props. One card each, same chrome as the shelf. */
export function SampleScenes() {
  const scenes: { key: string; title: string; node: ReactNode }[] = [
    { key: "illustrations/cover-flow", title: "Cover Flow", node: (
      <CoverFlow itemWidth={140} itemHeight={140} caption controls items={AGENTS.map((agent) => ({ id: agent.name, title: agent.name, subtitle: "Agent", image: initialsImage(agent.name, agent.hue), alt: agent.name }))} />
    ) },
    { key: "illustrations/model-orbit", title: "Model Orbit", node: (
      <ModelOrbit labels models={AGENTS.map((agent) => ({ name: agent.name, logo: glyph(agent.name.charAt(0), agent.hue) }))} label="Agents herdview can watch" />
    ) },
    { key: "illustrations/team-invite", title: "Team Invite", node: (
      <TeamInvite label="Invite someone to watch these panes" avatars={[
        { src: initialsImage("Lan Anh", 200), name: "Lan Anh" },
        { src: initialsImage("Minh Duc", 30), name: "Minh Duc" },
        { src: initialsImage("Thu Ha", 300), name: "Thu Ha" },
      ]} />
    ) },
    { key: "illustrations/agent-team", title: "Agent Team", node: (
      <AgentTeam prompt="Split the release checklist across three panes" label="A crew of agents" members={[
        { role: "Builder", avatar: initialsImage("Builder", 20), tools: ["slack"] },
        { role: "Reviewer", avatar: initialsImage("Reviewer", 210), tools: ["gmail"] },
        { role: "Tester", avatar: initialsImage("Tester", 140), tools: ["hubspot"] },
      ]} />
    ) },
    { key: "blocks/logo-marquee", title: "Logo Marquee", node: (
      <LogoMarquee label="Agents seen on this host" labels="beside" logos={AGENTS.map((agent) => ({ name: agent.name, svg: glyph(agent.name.charAt(0), agent.hue) }))} />
    ) },
    { key: "blocks/testimonial-wall", title: "Testimonial Wall", node: (
      <TestimonialWall columns={2} label="What a remote watcher might say" items={[
        { quote: "I answered a blocked agent from my phone on the bus.", name: "Sample user", role: "Developer" },
        { quote: "The Needs you list is the only thing I look at now.", name: "Sample user", role: "Team lead" },
        { quote: "Two machines, one board.", name: "Sample user", role: "Operator" },
        { quote: "Split view made reviewing two panes painless.", name: "Sample user", role: "Reviewer" },
      ]} />
    ) },
  ];
  return (
    <>
      {scenes.map((scene) => (
        <article key={scene.key} className="hv-lab-card" data-shelf={scene.key} aria-label={scene.title}>
          <header className="hv-lab-card__head">
            <h4 className="hv-lab-card__title">{scene.title}</h4>
            <SampleBadge />
          </header>
          <div className="hv-lab-card__body" data-hv-demo=""><CardBoundary>{scene.node}</CardBoundary></div>
        </article>
      ))}
    </>
  );
}
