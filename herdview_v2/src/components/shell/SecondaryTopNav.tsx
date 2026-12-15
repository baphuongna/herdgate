"use client";

/*
 * Sketch-A secondary top navigation strip shared by Machines, Activity, and Settings (tickets 03–05).
 * Picture: sketches/a-act.jpg, a-m.jpg, a-set.jpg — one quiet header row with `Machines · Activity · Settings`
 * tabs on the left and view-specific filter / action controls on the right.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";
import { PhoneDrawerButton, PhoneMoreMenu } from "./PhoneNavChrome";
import { useShellChrome } from "./shell-chrome";

export type TopNavCurrent = "machines" | "activity" | "settings";

interface SecondaryTopNavProps {
  readonly current: TopNavCurrent;
  /** Optional right-side controls (filter pills, primary action, etc.). */
  readonly right?: ReactNode;
  /** Optional custom handler for Settings (e.g. when Settings is already open as a page). */
  readonly onSettings?: () => void;
  /**
   * learn-08: the links alone, as a row with no band of its own — for a page whose `PageFrame` already draws the
   * title and the controls. Same element, same testid and same links; it no longer carries the view's right-hand
   * controls, so a caller passing both `inline` and `right` gets only the links.
   */
  readonly inline?: boolean;
}

const linkClass = (active: boolean): string =>
  `inline-flex h-8 items-center rounded-(--aui-radius-sm) px-2 text-(length:--aui-text-13) transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--aui-focus) sm:px-2.5 ${
    active
      ? "bg-(--aui-subtle) font-medium text-(--aui-ink)"
      : "text-(--aui-text) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
  }`;

export function SecondaryTopNav({ current, right, onSettings, inline = false }: SecondaryTopNavProps) {
  const { t } = useT();
  const router = useRouter();
  const chrome = useShellChrome();
  const warm = (href: string): void => { router.prefetch(href); };

  const links = (
    <>
      <Link
        href="/machines"
        prefetch={false}
        onPointerEnter={() => warm("/machines")}
        onFocus={() => warm("/machines")}
        aria-current={current === "machines" ? "page" : undefined}
        className={linkClass(current === "machines")}
      >
        {t("view.machines")}
      </Link>
      <Link
        href="/activity"
        prefetch={false}
        onPointerEnter={() => warm("/activity")}
        onFocus={() => warm("/activity")}
        aria-current={current === "activity" ? "page" : undefined}
        className={linkClass(current === "activity")}
      >
        {t("shell.activity")}
      </Link>
      {onSettings ? (
        <button
          type="button"
          aria-current={current === "settings" ? "page" : undefined}
          onClick={onSettings}
          className={linkClass(current === "settings")}
        >
          {t("settings.title")}
        </button>
      ) : (
        <Link
          href="/settings"
          prefetch={false}
          onPointerEnter={() => warm("/settings")}
          onFocus={() => warm("/settings")}
          aria-current={current === "settings" ? "page" : undefined}
          className={linkClass(current === "settings")}
        >
          {t("settings.title")}
        </Link>
      )}
    </>
  );

  // A page that draws its own frame keeps these links (they are the only pointer route to Machines): they become one
  // band as well, inside the frame — no header, no border, no padding of its own.
  if (inline) {
    return (
      <nav
        data-testid={TESTID.shell.secondaryNav}
        aria-label={t("shell.views")}
        className="flex shrink-0 items-center gap-x-0.5 sm:gap-x-1 min-w-0"
      >
        {links}
      </nav>
    );
  }

  if (chrome.phone) {
    const title = current === "machines"
      ? t("view.machines")
      : current === "activity"
        ? t("shell.activity")
        : t("settings.title");
    const inlineRight = current === "machines" && right !== undefined && right !== null;
    return (
      <header
        data-testid={TESTID.shell.secondaryNav}
        className="flex w-full min-w-0 shrink-0 flex-col border-b border-(--aui-border) bg-(--aui-page)"
      >
        <div className="flex h-11 w-full min-w-0 items-center gap-1.5 px-1.5">
          <PhoneDrawerButton />
          <span className="min-w-0 flex-1 truncate text-(length:--aui-text-15) font-semibold text-(--aui-ink)">
            {title}
          </span>
          {inlineRight ? <div className="shrink-0">{right}</div> : null}
          <PhoneMoreMenu current={current} onSettings={onSettings} />
        </div>
        {!inlineRight && right ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-(--aui-border) px-3 py-1.5">
            {right}
          </div>
        ) : null}
      </header>
    );
  }

  return (
    <header
      data-testid={TESTID.shell.secondaryNav}
      className="flex min-h-12 w-full min-w-0 shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-(--aui-border) bg-(--aui-page) px-2.5 py-1.5 sm:gap-2 sm:px-4 md:px-6"
    >
      <nav aria-label={t("shell.views")} className="flex min-w-0 items-center gap-0.5 sm:gap-1">
        {links}
      </nav>
      {right ? <div className="flex flex-wrap items-center gap-2">{right}</div> : null}
    </header>
  );
}
