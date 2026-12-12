"use client";

/*
 * Small pieces every Settings section shares (kit-first ticket 05, sketches/a-set.jpg):
 *   - `Group`: an uppercase quiet section label above a rounded `--aui-surface` grouped row card with hairlines.
 *   - `SettingRow`: one clean row inside a card (label + description on the left, control on the right).
 *   - `PrefSwitch`: a switch row bound to a boolean pref, displaying "Saved: <what>" on change.
 */
import { Switch } from "@tavrix/components/switch";
import type { ReactNode } from "react";
import { usePrefState, useSaved } from "@/ui/settings/shared";
import type { MessageKey } from "@/lib/i18n";

/** A grouped row card matching sketches/a-set.jpg: small section heading above a rounded bordered surface. */
export function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <header className="px-0.5">
        <h3 className="text-(length:--aui-text-11) font-semibold tracking-[0.04em] text-(--aui-text) uppercase">
          {title}
        </h3>
        {hint ? <p className="mt-0.5 text-(length:--aui-text-12) text-(--aui-text)">{hint}</p> : null}
      </header>
      <div className="flex flex-col divide-y divide-(--aui-border) overflow-hidden rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface)">
        {children}
      </div>
    </section>
  );
}

/** One horizontal row inside a Group card: label + optional hint on the left, control on the right. */
export function SettingRow({
  label,
  hint,
  testId,
  children,
}: {
  label: string;
  hint?: string;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-testid={testId}
      className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-2.5"
    >
      <div className="min-w-[160px] flex-1">
        <div className="text-(length:--aui-text-13) font-medium text-(--aui-ink)">{label}</div>
        {hint ? <p className="text-(length:--aui-text-12) text-(--aui-text)">{hint}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** Full-width row inside a Group card (for lists, tables, or multi-field blocks). */
export function SettingBlockRow({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="flex flex-col gap-2.5 px-4 py-3">
      {children}
    </div>
  );
}

/** A switch row whose value is one boolean pref; every change says "Saved: <what>". */
export function PrefSwitch({
  prefKey,
  fallback,
  label,
  hint,
  what,
  testId,
}: {
  prefKey: string;
  fallback: boolean;
  label: string;
  hint?: string;
  what: MessageKey;
  testId?: string;
}) {
  const [value, setValue] = usePrefState<boolean>(prefKey, fallback);
  const saved = useSaved();
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <Switch
          label={label}
          description={hint}
          checked={value}
          data-testid={testId}
          onChange={(event) => {
            setValue(event.currentTarget.checked);
            saved(what);
          }}
        />
      </div>
    </div>
  );
}
