/*
 * Kit recipe 11 — Toaster: the one toast stack (blueprint §6.1 #12, §8.8): bottom-right on the
 * desktop, above the key bar on ≤ 560 px frames; ok/info settle after 3 s, warning/danger after
 * 8 s (also for actionable toasts); `aria-live="polite"`; `z = --hv-z-toast`. Uses the
 * notification-stack pattern with live, individually actionable cards built from Free buttons.
 */
import { useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { useT } from "@/lib/i18n";

export type ToastTone = "ok" | "info" | "warning" | "danger";

export type ToastAction = { label: string; onSelect: () => void };

export type ToastOptions = {
  tone?: ToastTone;
  message: string;
  /** One action, e.g. Undo — picking it also dismisses the toast */
  action?: ToastAction;
  /** Overrides the 3 s / 8 s default */
  duration?: number;
};

export type Toast = { id: number; tone: ToastTone; message: string; action?: ToastAction };

/** §8.8: success settles after 3 s, an error stays 8 s so it can be read and undone. */
const SETTLE_MS = 3_000;
const PERSIST_MS = 8_000;

const EMPTY: Toast[] = [];
let current = EMPTY;
let nextId = 0;
const listeners = new Set<() => void>();
const timers = new Map<number, number>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Push a toast; returns its id. Module-level so any component can report without wiring. */
export function toast(options: ToastOptions): number {
  const id = ++nextId;
  const tone = options.tone ?? "info";
  current = [...current, { id, tone, message: options.message, action: options.action }];
  const ms = options.duration ?? (options.action || tone === "warning" || tone === "danger" ? PERSIST_MS : SETTLE_MS);
  timers.set(id, window.setTimeout(() => dismissToast(id), ms));
  emit();
  return id;
}

export function dismissToast(id: number): void {
  window.clearTimeout(timers.get(id));
  timers.delete(id);
  const size = current.length;
  current = current.filter((item) => item.id !== id);
  if (current.length !== size) emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useToast(): { toast: typeof toast; dismiss: typeof dismissToast } {
  return { toast, dismiss: dismissToast };
}

function useToasts(): Toast[] {
  return useSyncExternalStore(subscribe, () => current, () => EMPTY);
}

export function Toaster({ testId }: { testId?: string }) {
  const { t } = useT();
  const items = useToasts();
  return (
    <div className="hv-toaster" role="region" aria-live="polite" aria-label={t("kit.toaster.region")} data-testid={testId}>
      {items.map((item) => (
        <div key={item.id} className="hv-toast" data-tone={item.tone}>
          <span className="hv-toast__msg">{item.message}</span>
          <span className="hv-toast__row">
            {item.action != null && (
              <Button variant="ghost" size="sm" className="hv-toast__action"
                onClick={() => {
                  item.action?.onSelect();
                  dismissToast(item.id);
                }}
              >
                {item.action.label}
              </Button>
            )}
            <Button variant="ghost" size="sm" className="hv-toast__close" aria-label={t("kit.toaster.dismiss")} onClick={() => dismissToast(item.id)} icon={<X size={12} aria-hidden="true" />} />
          </span>
        </div>
      ))}
    </div>
  );
}
