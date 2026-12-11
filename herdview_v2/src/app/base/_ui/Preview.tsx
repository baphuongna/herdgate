"use client";

// Live preview of one catalog item. Client-only on purpose: the prerendered HTML carries a shell, never a vendor
// demo (so `next build` cannot fail on a demo that touches `window`, and the HTML has no inline style attributes).
// `data-preview` is the contract the render check (scripts/render-check.mjs) reads:
//   loading | ok | empty (rendered nothing) | error (threw, or the export is not a component) | none (no zero-argument preview)
import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { previews } from "@tavrix/previews";
import { SAMPLE_PROPS } from "./sample-props";

type State =
  | { phase: "loading" }
  | { phase: "none" }
  | { phase: "error"; message: string }
  | { phase: "ready"; Item: ComponentType<Record<string, unknown>> };

const errorMessage = (error: unknown): string => (error instanceof Error ? `${error.name}: ${error.message}` : String(error));

const isRenderable = (value: unknown): value is ComponentType<Record<string, unknown>> =>
  typeof value === "function" || (typeof value === "object" && value !== null && "$$typeof" in value);

class Boundary extends Component<{ onError: (message: string) => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown): void {
    this.props.onError(errorMessage(error));
  }
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

export function Preview({ itemKey }: { itemKey: string }) {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [rendered, setRendered] = useState<"pending" | "ok" | "empty">("pending");
  const [crash, setCrash] = useState<string | null>(null);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const entry = previews[itemKey];
    if (!entry) {
      setState({ phase: "none" });
      return;
    }
    let cancelled = false;
    entry
      .load()
      .then((module) => {
        if (cancelled) return;
        const Item = module[entry.exportName];
        setState(isRenderable(Item) ? { phase: "ready", Item } : { phase: "error", message: `export "${entry.exportName}" is not a component` });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ phase: "error", message: errorMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [itemKey]);

  // Two frames after the component mounts: effects and first paint have run, so an empty host means it drew nothing.
  useEffect(() => {
    if (state.phase !== "ready") return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setRendered(host.current && host.current.childElementCount > 0 ? "ok" : "empty"));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [state]);

  const phase =
    state.phase === "ready" ? (crash !== null ? "error" : rendered === "pending" ? "loading" : rendered) : state.phase;
  const message = crash ?? (state.phase === "error" ? state.message : "");

  return (
    <section data-preview={phase} aria-label="Live preview" className="rounded-lg border border-line bg-surface p-4">
      {state.phase === "ready" && crash === null ? (
        <div ref={host} className="min-h-24 overflow-auto">
          <Boundary onError={setCrash}>
            <state.Item {...SAMPLE_PROPS[itemKey]} />
          </Boundary>
        </div>
      ) : null}
      {phase === "loading" && state.phase !== "ready" ? <p className="text-sm text-muted">Loading preview…</p> : null}
      {phase === "none" ? (
        <p className="text-sm text-muted">
          This item ships no preview that renders without props. Its source and docs are below.
        </p>
      ) : null}
      {phase === "empty" ? <p className="text-sm text-warning">The preview rendered no elements.</p> : null}
      {phase === "error" ? (
        <p role="alert" className="font-mono text-sm break-words text-danger">
          {message}
        </p>
      ) : null}
    </section>
  );
}
