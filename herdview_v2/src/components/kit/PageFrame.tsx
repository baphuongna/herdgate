/*
 * PageFrame — NEW. The base has no page frame: a flush surface stacking a 52 px title row (48 px on the phone), an
 * optional 42 px controls row, an optional one-line notice, then the page's own scroller, with ONE
 * `--page-gutter` (24 px wide / 16 px narrow) as the only side edge and no padding on the scroller itself. The
 * arrangement is Orca's rail page (RailPage.tsx:7-22, commit a81335d0a48) re-derived, not copied.
 *
 * Composed, because this fork's `app-shell` exports no page-header pieces: no `SectionHead`, `SearchField`,
 * `SortButton` or `FilterButton` (src/screens/app-shell/index.tsx exports `AppShell`, `EmptyState`, `Skeleton`,
 * `Icon`, `ShellMenu` and icons only), and its one header slot is the app-wide `AppShellProps.header` — a
 * title + actions row for the whole shell, which `ShellFrame.tsx:362` turns off with `header={false}` because the
 * pages own their chrome. It carries no toolbar, no notice and no gutter, so it cannot be this frame.
 * The band contents are the caller's, from the kit's own items: `@tavrix/components/icon-button` for back,
 * `@tavrix/components/badge` + `@tavrix/components/button` for the notice, and whatever the page passes for actions
 * (a `button`) and toolbar (`segmented-control`, `text-field`, `dropdown-menu`). The toolbar band wraps
 * (never scrolls sideways: the fleet and decision-card suites forbid a scroller wider than its room at 390) — one
 * 42 px row on the desktop, tabs then search on the phone, as the pages had before the frame.
 */
"use client";

import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { IconButton } from "@tavrix/components/icon-button";
import type { ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ArrowLeft01Icon, Icon } from "@/screens/app-shell";
import { pageFrameBands } from "./model.ts";

/** A notice is one line with a tone mark, the sentence, and at most one action: nothing here takes two. */
export interface PageFrameNotice {
  tone: Extract<BadgeTone, "info" | "success" | "warning" | "danger">;
  text: ReactNode;
  action?: { label: ReactNode; onClick: () => void };
}

export interface PageFrameProps {
  title: ReactNode;
  /** The phone's leading control when the page was opened from a list: an icon button with this label. */
  back?: { label: string; onClick: () => void };
  /** A phone-only control before the title (the drawer toggle the phone pages keep). */
  leading?: ReactNode;
  /** Right end of the header: the page's buttons and counts. */
  actions?: ReactNode;
  /** The 42 px controls row; without it the band does not render at all. */
  toolbar?: ReactNode;
  /** The one-line notice; without it the band does not render at all. */
  notice?: PageFrameNotice | null;
  /** The page body: these children scroll inside the frame, which pads nothing and leaves each row its own gutter. */
  children: ReactNode;
  testId?: string;
}

export function PageFrame({ title, back, leading, actions, toolbar, notice, children, testId }: PageFrameProps): ReactNode {
  const bands = pageFrameBands({ toolbar: toolbar !== undefined && toolbar !== null, notice: notice !== undefined && notice !== null });
  return (
    <div
      data-testid={testId}
      className="bg-(--aui-page) text-(--aui-text) flex flex-col min-h-0 flex-1 [--page-gutter:1.5rem] max-sm:[--page-gutter:1rem]"
    >
      {bands.map((band) => {
        if (band === "header") {
          return (
            <header
              key={band}
              data-testid={TESTID.pageFrame.header}
              className="border-b border-(--aui-border) bg-(--aui-page) flex items-center gap-2 shrink-0 h-13 max-sm:h-12 px-(--page-gutter)"
            >
              {back ? (
                <span className="hidden max-sm:inline-flex">
                  <IconButton icon={<Icon icon={ArrowLeft01Icon} size={16} />} label={back.label} onClick={back.onClick} />
                </span>
              ) : null}
              {leading ? <span className="hidden max-sm:inline-flex">{leading}</span> : null}
              <h1 className="m-0 basis-0 grow min-w-0 truncate font-semibold text-(length:--aui-text-15) text-(--aui-ink)">{title}</h1>
              {actions ? <div className="flex items-center shrink-0 gap-x-1.5">{actions}</div> : null}
            </header>
          );
        }
        if (band === "toolbar") {
          return (
            <div
              key={band}
              data-testid={TESTID.pageFrame.toolbar}
              className="border-b border-(--aui-border) bg-(--aui-page) flex flex-wrap items-center gap-2 shrink-0 min-h-10.5 px-(--page-gutter)"
            >
              {toolbar}
            </div>
          );
        }
        if (band === "notice") {
          return (
            <div
              key={band}
              data-testid={TESTID.pageFrame.notice}
              role="status"
              className="border-b border-(--aui-border) bg-(--aui-page) flex items-center gap-2 shrink-0 min-h-9 px-(--page-gutter)"
            >
              <Badge tone={notice!.tone} dot />
              <span className="basis-0 grow min-w-0 truncate text-(length:--aui-text-12) text-(--aui-text)">{notice!.text}</span>
              {notice!.action ? (
                <Button size="sm" variant="ghost" onClick={notice!.action.onClick}>
                  {notice!.action.label}
                </Button>
              ) : null}
            </div>
          );
        }
        return (
          <div key={band} className="overflow-y-auto min-h-0 flex-1">
            {children}
          </div>
        );
      })}
    </div>
  );
}
