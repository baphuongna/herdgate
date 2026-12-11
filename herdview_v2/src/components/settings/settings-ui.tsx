"use client";

/*
 * Small pieces every Settings section shares (ticket 09): a titled group of rows, and a switch row bound to a pref.
 * Built from the base `switch`; colours through `--aui-*` variables only.
 */
import { Switch } from "@tavrix/components/switch";
import type { ReactNode } from "react";
import { usePrefState, useSaved } from "@/ui/settings/shared";
import type { MessageKey } from "@/lib/i18n";

/** A titled group inside a section: a heading, an optional hint, then its controls. */
export function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-(--aui-border) pb-5 last:border-b-0">
      <header>
        <h3 className="text-sm font-semibold text-(--aui-ink)">{title}</h3>
        {hint ? <p className="text-xs text-(--aui-muted)">{hint}</p> : null}
      </header>
      {children}
    </section>
  );
}

/** A switch whose value is one boolean pref; every change says "Saved: <what>". */
export function PrefSwitch({ prefKey, fallback, label, hint, what, testId }: {
  prefKey: string; fallback: boolean; label: string; hint?: string; what: MessageKey; testId?: string;
}) {
  const [value, setValue] = usePrefState<boolean>(prefKey, fallback);
  const saved = useSaved();
  return (
    <Switch
      label={label}
      description={hint}
      checked={value}
      data-testid={testId}
      onChange={(event) => { setValue(event.currentTarget.checked); saved(what); }}
    />
  );
}
