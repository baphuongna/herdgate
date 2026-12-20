"use client";

/*
 * Small pieces every Settings section shares (kit-first ticket 05, sketches/a-set.jpg):
 *   - `Group`: an uppercase quiet section label above a rounded `--aui-surface` grouped row card with hairlines.
 *   - `SettingRow`: one clean row inside a card (label + description on the left, control on the right).
 *   - `PrefSwitch`: a switch row bound to a boolean pref, displaying "Saved: <what>" on change.
 *   - `SectionHeading`: the heading the index scrolls to, which explains itself on a kit tooltip (learn-09).
 *   - `AdvancedRows`: the composed fold at the end of a section that keeps its rare rows (learn-09).
 * learn-09: every row is also a search target — `data-setting-id` names it from `lib/client/settings-meta.ts`.
 */
import { IconButton } from "@tavrix/components/icon-button";
import { Switch } from "@tavrix/components/switch";
import { Tooltip } from "@tavrix/components/tooltip";
import { ArrowRight01Icon, Icon, InformationCircleIcon } from "@/screens/app-shell";
import { createContext, useContext, useState, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { usePrefState, useSaved } from "@/ui/settings/shared";
import { RowHint } from "@/ui/settings/row-hint.tsx";
import type { HintStatus } from "@/ui/settings/machine/hint-state.ts";
import { useT, type MessageKey } from "@/lib/i18n";

/** A grouped row card matching sketches/a-set.jpg: rounded bordered surface with hairlines between its rows. */
export function Group({ title, hint, settingId, children }: { title: string; hint?: string; settingId?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2" data-setting-id={settingId}>
      <header className="px-0.5">
        <h3 className="text-(length:--aui-text-11) font-semibold tracking-[0.04em] text-(--aui-text) uppercase">{title}</h3>
        {hint ? <p className="mt-0.5 text-(length:--aui-text-12) text-(--aui-text)">{hint}</p> : null}
      </header>
      <div className="flex flex-col divide-y divide-(--aui-border) overflow-hidden rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface)">
        {children}
      </div>
    </section>
  );
}

/** One row inside a Group card: label + optional hint on the left, control on the right. A two-column grid, not
 *  `justify-between` with `flex-wrap`: a long hint never pushes the control onto its own line, and every control in a
 *  card lines up on the same right edge (ticket 17). Under 640 px the control sits under the label, full width.
 *  learn-10: the hint line is a reserved box with four states (`RowHint`), and `hintStatus`/`onHintRetry` are how a row
 *  says a write is running or failed without moving anything. */
export function SettingRow({ label, hint, hintStatus, onHintRetry, settingId, children }: {
  label: string;
  hint?: string;
  hintStatus?: HintStatus;
  onHintRetry?: () => void;
  settingId?: string;
  children?: ReactNode;
}) {
  return (
    <div
      data-testid={TESTID.settings.row}
      data-setting-id={settingId}
      className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-2.5 max-sm:grid-cols-1 max-sm:items-start"
    >
      <div className="min-w-0">
        <div className="text-(length:--aui-text-13) font-medium text-(--aui-ink)">{label}</div>
        <RowHint hint={hint} status={hintStatus} onRetry={onHintRetry} />
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 max-sm:justify-start">{children}</div>
    </div>
  );
}

/** Full-width row inside a Group card (for lists, tables, or multi-field blocks). */
export function SettingBlockRow({ children, testId, settingId }: { children: ReactNode; testId?: string; settingId?: string }) {
  return (
    <div data-testid={testId} data-setting-id={settingId} className="flex flex-col gap-2.5 px-4 py-3">
      {children}
    </div>
  );
}

/** A switch row whose value is one boolean pref; every change says "Saved: <what>". */
export function PrefSwitch({ prefKey, fallback, label, hint, what, testId, settingId }: {
  prefKey: string;
  fallback: boolean;
  label: string;
  hint?: string;
  what: MessageKey;
  testId?: string;
  settingId?: string;
}) {
  const [value, setValue] = usePrefState<boolean>(prefKey, fallback);
  const saved = useSaved();
  return (
    <div data-testid={TESTID.settings.row} data-setting-id={settingId} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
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

/** A section's own heading on the one long Settings page (ticket 17): its name, a kit `IconButton` that explains the
 *  section through the kit tooltip (learn-09: what a section is for belongs on its header, not as loose text wedged
 *  between that header and the card underneath), and the anchor the left index and the phone chip bar scroll to. */
export function SectionHeading({ id, title, info }: { id: string; title: string; info?: string }) {
  return (
    <header data-section-heading={id} className="flex scroll-mt-4 items-center gap-1.5">
      <h2 className="text-lg font-semibold tracking-tight text-(--aui-ink)">{title}</h2>
      {info ? (
        <Tooltip content={info} side="bottom" align="start">
          <IconButton icon={<Icon icon={InformationCircleIcon} size={14} />} label={info} size="sm" />
        </Tooltip>
      ) : null}
    </header>
  );
}

/* The fold's chevron in both states: class lists here, because a class string inside JSX reads as copy to the i18n scanner. */
const CHEVRON = "inline-flex transition-transform";
const CHEVRON_OPEN = "inline-flex rotate-90 transition-transform";

/** Which shape is drawing the rows. The page runs every section down one scroll, so a rare row costs the reader a
 *  screen of scrolling and folds away; the layer shows one section at a time, where nothing crowds anything and the
 *  fold starts open — the controls stay where the suites and the reader already reach for them (K6). */
const Shape = createContext<"page" | "layer">("page");

/** K2c: the kit has no accordion (163 components, `herdview_v2/vendor/tavrix/code/components/`), and a section's rare rows
 *  still have to be on the page without crowding it — so the fold is composed as the kit's own rows are: a card whose
 *  first row is a `SettingRow` whose trailing control is a kit `IconButton` with a chevron that turns (`aria-expanded`),
 *  the rows it holds beneath it at one indent. */
export function AdvancedRows({ children }: { children: ReactNode }) {
  const { t } = useT();
  const shape = useContext(Shape);
  const [open, setOpen] = useState(shape === "layer");
  return (
    <div className="flex flex-col overflow-hidden rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface)">
      <SettingRow label={t("settings.advanced")}>
        <IconButton
          icon={<span className={open ? CHEVRON_OPEN : CHEVRON}><Icon icon={ArrowRight01Icon} size={14} /></span>}
          label={t("settings.advanced")}
          size="sm"
          aria-expanded={open}
          onClick={() => setOpen((was) => !was)}
        />
      </SettingRow>
      {open ? <div className="flex flex-col divide-y divide-(--aui-border) border-t border-(--aui-border) pl-4">{children}</div> : null}
    </div>
  );
}

/** One section's rows: the shape (page or layer) a fold reads to decide whether it starts open. */
export function SectionShape({ shape, children }: { shape: "page" | "layer"; children: ReactNode }) {
  return <Shape.Provider value={shape}>{children}</Shape.Provider>;
}
