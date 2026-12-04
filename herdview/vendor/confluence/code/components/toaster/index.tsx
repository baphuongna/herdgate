/* Adapted from Affect UI (components/toaster-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, useSyncExternalStore, useState, type CSSProperties, type ReactNode } from "react";
import "./index.css";

/*
 * Toaster – calm toasts from anywhere. A labelled region holds a stack that fans out on hover, promise
 * toasts morph from spinner to check, and a timer bar drains along the bottom of each toast.
 */

export type ToastId = string | number;
export type ToastOptions = {
  id?: ToastId;
  description?: ReactNode;
  action?: { label: string; onClick: (event: React.MouseEvent) => void };
  duration?: number;
  icon?: ReactNode;
  toaster?: string;
  onDismiss?: () => void;
};
export type ToastItem = {
  id: ToastId;
  title: ReactNode;
  kind: "plain" | "success" | "error" | "info" | "loading";
  createdAt: number;
  options: ToastOptions;
};

export type ToasterProps = {
  position?: "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
  inline?: boolean;
  id?: string;
  duration?: number;
  visibleToasts?: number;
  expand?: boolean;
  offset?: number;
  gap?: number;
  hotkey?: string | null;
  hairline?: boolean;
  closeButton?: boolean;
  label?: string;
  className?: string;
};

const listeners = new Set<() => void>();
let store: ToastItem[] = [];
let nextId = 1;
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const getSnapshot = () => store;

const add = (title: ReactNode, kind: ToastItem["kind"], options: ToastOptions = {}) => {
  while (options.id == null && store.some((item) => item.id === nextId)) nextId++;
  const id = options.id ?? nextId++;
  const item: ToastItem = { id, title, kind, createdAt: Date.now(), options };
  store = store.some((t) => t.id === id) ? store.map((t) => (t.id === id ? item : t)) : [...store, item];
  emit();
  return id;
};
const dismiss = (id?: ToastId) => {
  const removed = store.filter((t) => id == null || t.id === id);
  store = id == null ? [] : store.filter((t) => t.id !== id);
  emit();
  removed.forEach((item) => item.options.onDismiss?.());
};

type ToastFn = {
  (title: ReactNode, options?: ToastOptions): ToastId;
  success: (title: ReactNode, options?: ToastOptions) => ToastId;
  error: (title: ReactNode, options?: ToastOptions) => ToastId;
  info: (title: ReactNode, options?: ToastOptions) => ToastId;
  loading: (title: ReactNode, options?: ToastOptions) => ToastId;
  dismiss: (id?: ToastId) => void;
  promise: <T>(promise: Promise<T> | (() => Promise<T>), messages: {
    loading: ReactNode | { title: ReactNode; description?: ReactNode };
    success: ReactNode | { title: ReactNode; description?: ReactNode } | ((result: T) => ReactNode | { title: ReactNode; description?: ReactNode });
    error: ReactNode | { title: ReactNode; description?: ReactNode } | ((error: unknown) => ReactNode | { title: ReactNode; description?: ReactNode });
  }, options?: ToastOptions) => Promise<T>;
};

export const toast = ((title: ReactNode, options?: ToastOptions) => add(title, "plain", options)) as ToastFn;
toast.success = (title, options) => add(title, "success", options);
toast.error = (title, options) => add(title, "error", options);
toast.info = (title, options) => add(title, "info", options);
toast.loading = (title, options) => add(title, "loading", options);
toast.dismiss = dismiss;
toast.promise = async (promise, messages, options) => {
  const loading = typeof messages.loading === "object" && messages.loading !== null && "title" in messages.loading ? messages.loading : { title: messages.loading };
  const id = add(loading.title, "loading", { ...options, description: loading.description, duration: Infinity });
  try {
    const result = await (typeof promise === "function" ? promise() : promise);
    const success = typeof messages.success === "function" ? messages.success(result) : messages.success;
    const data = typeof success === "object" && success !== null && "title" in success ? success : { title: success };
    add(data.title, "success", { ...options, id, description: data.description });
    return result;
  } catch (error) {
    const failure = typeof messages.error === "function" ? messages.error(error) : messages.error;
    const data = typeof failure === "object" && failure !== null && "title" in failure ? failure : { title: failure };
    add(data.title, "error", { ...options, id, description: data.description });
    throw error;
  }
};

const KIND_ICON: Record<ToastItem["kind"], string> = { plain: "•", success: "✓", error: "×", info: "i", loading: "" };

export function Toaster({
  position = "bottom-right",
  inline = false,
  id,
  duration = 4000,
  visibleToasts = 3,
  expand = false,
  offset,
  gap = 10,
  hotkey = "F8",
  hairline = true,
  closeButton = true,
  label = "Notifications",
  className,
}: ToasterProps) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const hover = hovered || focused;
  const region = useRef<HTMLElement>(null);
  const timers = useRef(new Map<ToastId, { item: ToastItem; remaining: number; last: number }>());
  const swipe = useRef<{ x: number; y: number; target: HTMLElement } | null>(null);
  const mine = items.filter((t) => id === undefined ? !t.options.toaster : t.options.toaster === id);
  const shown = mine.slice(-visibleToasts).reverse();
  const fan = expand || hover;
  const base = offset ?? (inline ? 20 : 24);

  const style = {
    "--ui-tsc-offset": `${base}px`,
    "--ui-tsc-gap": `${gap}px`,
    position: inline ? "absolute" : "fixed",
    [position.startsWith("top") ? "top" : "bottom"]: base,
    [position.includes("left") ? "left" : position.includes("center") ? "left" : "right"]: position.includes("center") ? "50%" : base,
  } as CSSProperties;

  useEffect(() => {
    if (!hotkey) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === hotkey) { const target = region.current?.querySelector<HTMLElement>(".ui-tsc__toast"); if (target) { event.preventDefault(); target.focus(); } }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hotkey]);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const current = store.filter((t) => id === undefined ? !t.options.toaster : t.options.toaster === id);
      for (const key of timers.current.keys()) if (!current.some((t) => t.id === key)) timers.current.delete(key);
      for (const item of current) {
        const life = item.options.duration ?? (item.kind === "loading" ? Infinity : duration);
        let timer = timers.current.get(item.id);
        if (!timer || timer.item !== item) { timer = { item, remaining: life, last: now }; timers.current.set(item.id, timer); }
        if (!hover && !document.hidden) timer.remaining -= now - timer.last;
        timer.last = now;
        if (timer.remaining <= 0) dismiss(item.id);
      }
    };
    tick();
    const onVisibility = () => { const now = Date.now(); for (const timer of timers.current.values()) timer.last = now; };
    document.addEventListener("visibilitychange", onVisibility);
    const interval = window.setInterval(tick, 100);
    return () => { window.clearInterval(interval); document.removeEventListener("visibilitychange", onVisibility); };
  }, [duration, hover, id, items]);

  return (
    <>
      <section
        ref={region}
        className={["ui-tsc", className].filter(Boolean).join(" ")}
        data-position={position}
        data-paused={hover || undefined}
        data-fan={fan || undefined}
        style={style}
        aria-label={hotkey ? `${label} (${hotkey})` : label}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && shown.length) { event.preventDefault(); dismiss(shown[0].id); }
        }}
      >
        <span className="ui-tsc__sr" role="status" aria-live="polite">{shown[0] && <>{shown[0].title} {shown[0].options.description}</>}</span>
        {shown.map((item, i) => {
          const life = item.options.duration ?? (item.kind === "loading" ? Infinity : duration);
          return (
            <article
              key={`${item.id}-${item.createdAt}`}
              className="ui-tsc__toast"
              data-kind={item.kind}
              tabIndex={0}
              style={{ "--ui-tsc-i": i, "--ui-tsc-gap": `${gap}px`, zIndex: shown.length - i } as CSSProperties}
              aria-label={typeof item.title === "string" ? item.title : undefined}
              onPointerDown={(event) => { if ((event.target as HTMLElement).closest("button")) return; swipe.current = { x: event.clientX, y: event.clientY, target: event.currentTarget }; event.currentTarget.setPointerCapture(event.pointerId); }}
              onPointerMove={(event) => { if (!swipe.current || swipe.current.target !== event.currentTarget) return; const dx = event.clientX - swipe.current.x; const dy = event.clientY - swipe.current.y; event.currentTarget.style.setProperty("--ui-tsc-swipe-x", `${dx}px`); event.currentTarget.style.setProperty("--ui-tsc-swipe-y", `${Math.max(0, dy)}px`); }}
              onPointerUp={(event) => { if (!swipe.current || swipe.current.target !== event.currentTarget) return; const dx = event.clientX - swipe.current.x; const dy = event.clientY - swipe.current.y; swipe.current = null; event.currentTarget.style.removeProperty("--ui-tsc-swipe-x"); event.currentTarget.style.removeProperty("--ui-tsc-swipe-y"); if (Math.abs(dx) > 70 || dy > 70) dismiss(item.id); }}
              onPointerCancel={(event) => { swipe.current = null; event.currentTarget.style.removeProperty("--ui-tsc-swipe-x"); event.currentTarget.style.removeProperty("--ui-tsc-swipe-y"); }}
            >
              <div className="ui-tsc__body">
                <span className="ui-tsc__icon" aria-hidden="true">{item.options.icon ?? (item.kind === "loading" ? <i className="ui-tsc__spinner" /> : KIND_ICON[item.kind])}</span>
                <span className="ui-tsc__text"><b>{item.title}</b>{item.options.description && <span>{item.options.description}</span>}</span>
                {item.options.action && <button type="button" className="ui-tsc__action" onClick={(e) => { item.options.action?.onClick(e); if (!e.defaultPrevented) dismiss(item.id); }}>{item.options.action.label}</button>}
                {closeButton && <button type="button" className="ui-tsc__close" aria-label={typeof item.title === "string" ? `Close ${item.title}` : "Close notification"} onClick={() => dismiss(item.id)}>×</button>}
              </div>
              {hairline && life !== Infinity && <span className="ui-tsc__hair" style={{ animationDuration: `${life}ms`, animationPlayState: hover ? "paused" : "running" }} aria-hidden="true" />}
            </article>
          );
        })}
      </section>
    </>
  );
}
