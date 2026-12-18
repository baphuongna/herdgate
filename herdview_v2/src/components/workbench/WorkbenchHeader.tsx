"use client";

/*
 * Sketch-A Workbench top bar (ticket 01 + ticket 10):
 *   Desktop (48px): host › space › pane breadcrumb + status pill, Terminal | Chat switch (K11),
 *                   right agent panel toggle, Git/Files tool icons, and pane ⋯ menu.
 *   Phone   (44px): sidebar drawer toggle with Needs-you badge, pane + host›space stack, compact
 *                   Terminal⇄Chat switch, and top ⋯ menu (Needs you / Machines / Activity / Settings
 *                   plus pane actions). Every icon-only button carries an aria-label.
 */
import { useState } from "react";
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu";
import { useBackLayer } from "@/lib/client/back-layers";
import { TESTID } from "../../../scripts/testids.ts";
import { AgentMark, compactAge, paneToneOf } from "@/components/shell/AgentMark";
import { PhoneDrawerButton, usePhoneNavItems } from "@/components/shell/PhoneNavChrome";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { agentEntryOf } from "@/lib/client/agent-roster";
import { outcomeWordKeyOf } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import {
  ArrowRight01Icon,
  ChatsIcon,
  CommandLineIcon,
  File01Icon,
  Activity01Icon,
  FileCodeIcon,
  Icon,
  MoreHorizontalIcon,
  SidebarLeftIcon,
  SidebarRightIcon,
} from "@/screens/app-shell";

/** Terminal | Chat, and Thread for a herdgate team member's pane (ticket 07). */
export type PaneViewMode = "terminal" | "chat" | "thread";

interface WorkbenchHeaderProps {
  readonly hostName: string;
  readonly spaceLabel: string | null;
  readonly terminal: Terminal | null;
  readonly meta?: TerminalMeta;
  readonly paneTitle: string;
  readonly sinceMs?: number;
  readonly viewMode: PaneViewMode;
  readonly onViewMode: (mode: PaneViewMode) => void;
  /** The pane runs a team member: the switch offers Thread (its messages, as data). */
  readonly threadAvailable?: boolean;
  readonly canTools: boolean;
  readonly onOpenGit: () => void;
  readonly onOpenFiles: () => void;
  readonly menuItems: DropdownMenuItem[] | null;
}

function StatusPill({ terminal, sinceMs }: { readonly terminal: Terminal; readonly sinceMs?: number }) {
  const { t } = useT();
  const state = terminal.status?.state;
  if (!state) return null;
  const age = compactAge(sinceMs);
  if (state === "blocked") {
    return (
      <span className="shrink-0 rounded-full bg-(--aui-warning-soft) px-2 py-0.5 text-(length:--aui-text-11) leading-tight font-medium text-(--aui-warning)">
        {age ? t("workbench.waitingForYouAge", { age }) : t("workbench.waitingForYou")}
      </span>
    );
  }
  const toneClass =
    state === "working"
      ? "bg-(--aui-info-soft) text-(--aui-info)"
      : state === "done"
        ? "bg-(--aui-success-soft) text-(--aui-success)"
        : "bg-(--aui-subtle) text-(--aui-muted)";
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-(length:--aui-text-11) leading-tight font-medium ${toneClass}`}>
      {t(outcomeWordKeyOf(state))}
    </span>
  );
}

function ViewSwitch({
  mode,
  onChange,
  compact,
  thread = false,
}: {
  readonly mode: PaneViewMode;
  readonly onChange: (mode: PaneViewMode) => void;
  readonly compact: boolean;
  readonly thread?: boolean;
}) {
  const { t } = useT();
  const itemClass = (active: boolean): string =>
    `inline-flex items-center gap-1.5 rounded-(--aui-radius-sm) px-2 text-(length:--aui-text-12) font-medium transition-colors ${
      compact ? "h-7 min-w-8 justify-center px-1.5" : "h-6"
    } ${
      active
        ? "bg-(--aui-surface) text-(--aui-ink) shadow-(--aui-shadow-card)"
        : "text-(--aui-muted) hover:text-(--aui-ink)"
    }`;

  return (
    <div
      role="radiogroup"
      aria-label={t("workbench.viewTerminal")}
      data-testid={TESTID.workbench.viewSwitch}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-(--aui-radius) border border-(--aui-border) bg-(--aui-subtle) p-0.5"
    >
      <button
        type="button"
        role="radio"
        aria-checked={mode === "terminal"}
        aria-label={compact ? t("workbench.viewTerminal") : undefined}
        data-testid={TESTID.workbench.viewTerminal}
        onClick={() => onChange("terminal")}
        className={itemClass(mode === "terminal")}
      >
        <Icon icon={CommandLineIcon} size={14} />
        {!compact && <span>{t("workbench.viewTerminal")}</span>}
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={mode === "chat"}
        aria-label={compact ? t("workbench.viewChat") : undefined}
        data-testid={TESTID.workbench.viewChat}
        onClick={() => onChange("chat")}
        className={itemClass(mode === "chat")}
      >
        <Icon icon={ChatsIcon} size={14} />
        {!compact && <span>{t("workbench.viewChat")}</span>}
      </button>
      {thread && (
        <button
          type="button"
          role="radio"
          aria-checked={mode === "thread"}
          aria-label={compact ? t("teams.viewThread") : undefined}
          data-testid={TESTID.teams.viewThread}
          onClick={() => onChange("thread")}
          className={itemClass(mode === "thread")}
        >
          <Icon icon={Activity01Icon} size={14} />
          {!compact && <span>{t("teams.viewThread")}</span>}
        </button>
      )}
    </div>
  );
}

export function WorkbenchHeader(props: WorkbenchHeaderProps) {
  const { t } = useT();
  const [paneMenuOpen, setPaneMenuOpen] = useState(false); // learn-4 ticket 03: controlled for the one layer stack
  useBackLayer(paneMenuOpen, () => setPaneMenuOpen(false), "pane-menu");
  const chrome = useShellChrome();
  const phoneNavItems = usePhoneNavItems("workbench");
  const {
    hostName,
    spaceLabel,
    terminal,
    meta,
    paneTitle,
    sinceMs,
    viewMode,
    onViewMode,
    threadAvailable = false,
    canTools,
    onOpenGit,
    onOpenFiles,
    menuItems,
  } = props;

  const entry = terminal ? agentEntryOf(terminal, meta) : null;
  const showMark = terminal !== null && (entry !== null || terminal.status !== null);
  const tone = terminal ? paneToneOf(terminal.status?.state, terminal.status?.state === "blocked") : "idle";
  const displayName =
    entry?.program && !paneTitle.toLowerCase().includes(entry.program.toLowerCase())
      ? `${entry.program} · ${paneTitle}`
      : paneTitle;

  const iconBtn =
    "grid size-7 shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink)";

  if (chrome.phone) {
    const phoneMenuItems: DropdownMenuItem[] = menuItems
      ? [...phoneNavItems, ...menuItems.map((item, index) => (index === 0 ? { ...item, divider: true } : item))]
      : phoneNavItems;
    return (
      <header
        data-testid={TESTID.workbench.header}
        className="flex h-11 shrink-0 items-center gap-1.5 bg-(--aui-page) px-1.5 shadow-[inset_0_-1px_0_var(--aui-border)]"
      >
        <PhoneDrawerButton />
        {showMark && <AgentMark tone={tone} seed={entry?.program ?? paneTitle} />}
        <div data-testid={TESTID.workbench.breadcrumb} className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-(length:--aui-text-13) font-semibold text-(--aui-ink)">
            {terminal ? paneTitle : hostName}
          </span>
          <span className="truncate text-(length:--aui-text-11) text-(--aui-muted)">
            {spaceLabel ? `${hostName} › ${spaceLabel}` : hostName}
          </span>
        </div>
        {terminal && <ViewSwitch mode={viewMode} onChange={onViewMode} compact thread={threadAvailable} />}
        <DropdownMenu
          items={phoneMenuItems}
          align="end"
          open={paneMenuOpen}
          onOpenChange={setPaneMenuOpen}
          aria-label={t("pane.menu")}
          trigger={({ toggle, triggerProps }) => (
            <button
              type="button"
              data-testid={TESTID.workbench.paneMenu}
              aria-label={t("pane.menu")}
              {...triggerProps}
              onClick={() => toggle()}
              className="grid size-11 shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
            >
              <Icon icon={MoreHorizontalIcon} size={17} />
            </button>
          )}
        />
      </header>
    );
  }

  return (
    <header
      data-testid={TESTID.workbench.header}
      className="flex h-12 shrink-0 items-center gap-2 border-b border-(--aui-border) bg-(--aui-page) px-3.5"
    >
      {chrome.sidebarCollapsed && (
        <button
          type="button"
          data-testid={TESTID.shell.sidebarToggle}
          aria-label={t("shell.expandSidebar")}
          onClick={chrome.toggleSidebar}
          className={iconBtn}
        >
          <Icon icon={SidebarLeftIcon} size={16} />
        </button>
      )}
      <div data-testid={TESTID.workbench.breadcrumb} className="flex min-w-0 flex-1 items-center gap-1.5 text-(length:--aui-text-13)">
        <span className="truncate text-(--aui-muted)">{hostName}</span>
        {spaceLabel && (
          <>
            <span className="shrink-0 text-(--aui-muted)" aria-hidden="true">
              <Icon icon={ArrowRight01Icon} size={12} />
            </span>
            <span className="truncate text-(--aui-muted)">{spaceLabel}</span>
          </>
        )}
        {terminal && (
          <>
            <span className="shrink-0 text-(--aui-muted)" aria-hidden="true">
              <Icon icon={ArrowRight01Icon} size={12} />
            </span>
            {showMark && <AgentMark tone={tone} seed={entry?.program ?? paneTitle} />}
            <span className="truncate font-semibold text-(--aui-ink)">{displayName}</span>
            <StatusPill terminal={terminal} sinceMs={sinceMs} />
          </>
        )}
      </div>

      {terminal && <ViewSwitch mode={viewMode} onChange={onViewMode} compact={false} thread={threadAvailable} />}

      <div className="flex shrink-0 items-center gap-0.5">
        {chrome.panelAvailable && (
          <button
            type="button"
            data-testid={TESTID.workbench.agentPanelToggle}
            aria-label={chrome.panelOpen && (chrome.rightTab === "agent" || chrome.usageOnly) ? t("shell.closeAgentPanel") : t("shell.openAgentPanel")}
            aria-pressed={chrome.panelOpen && (chrome.rightTab === "agent" || chrome.usageOnly)}
            onClick={chrome.togglePanel}
            className={`${iconBtn} ${chrome.panelOpen && (chrome.rightTab === "agent" || chrome.usageOnly) ? "bg-(--aui-subtle) text-(--aui-ink)" : ""}`}
          >
            <Icon icon={SidebarRightIcon} size={16} />
          </button>
        )}
        {canTools && (
          <>
            <button
              type="button"
              data-testid={TESTID.workbench.headerGit}
              aria-label={t("workbench.gitTool")}
              aria-pressed={chrome.panelOpen && chrome.rightTab === "git"}
              title={t("workbench.gitTool")}
              onClick={onOpenGit}
              className={`${iconBtn} ${chrome.panelOpen && chrome.rightTab === "git" ? "bg-(--aui-subtle) text-(--aui-ink)" : ""}`}
            >
              <Icon icon={FileCodeIcon} size={16} />
            </button>
            <button
              type="button"
              data-testid={TESTID.workbench.headerFiles}
              aria-label={t("workbench.filesTool")}
              aria-pressed={chrome.panelOpen && chrome.rightTab === "files"}
              title={t("workbench.filesTool")}
              onClick={onOpenFiles}
              className={`${iconBtn} ${chrome.panelOpen && chrome.rightTab === "files" ? "bg-(--aui-subtle) text-(--aui-ink)" : ""}`}
            >
              <Icon icon={File01Icon} size={16} />
            </button>
          </>
        )}
        {menuItems && (
          <DropdownMenu
            items={menuItems}
            align="end"
            open={paneMenuOpen}
            onOpenChange={setPaneMenuOpen}
            aria-label={t("pane.menu")}
            trigger={({ toggle, triggerProps }) => (
              <button
                type="button"
                data-testid={TESTID.workbench.paneMenu}
                aria-label={t("pane.menu")}
                {...triggerProps}
                onClick={() => toggle()}
                className={iconBtn}
              >
                <Icon icon={MoreHorizontalIcon} size={16} />
              </button>
            )}
          />
        )}
      </div>
    </header>
  );
}
