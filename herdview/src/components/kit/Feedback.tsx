/*
 * Kit recipe 12 — Feedback: the four states every surface shares (blueprint §6.1 #12, §7.3,
 * §8.8): Empty = one sentence + one action; ErrorState = three lines (what happened · why · what
 * you can do); Loading = skeletons at exactly Row size so the list never jumps; Spinner for a
 * busy control. Free bases: `empty-state`, `skeleton`, `spinner`; `art` adds a Free illustration
 * (§13.4) for the big empty states — a view with nothing in it, not a filtered-out list.
 */
import type { ReactNode } from "react";
import { FrostCloud } from "@tavrix/illustrations/frost-cloud/index";
import "@tavrix/illustrations/frost-cloud/index.css";
import { GhostedChat } from "@tavrix/illustrations/ghosted-chat/index";
import "@tavrix/illustrations/ghosted-chat/index.css";
import { TabOverload } from "@tavrix/illustrations/tab-overload/index";
import "@tavrix/illustrations/tab-overload/index.css";
import { SideFolder } from "@tavrix/illustrations/side-folder/index";
import "@tavrix/illustrations/side-folder/index.css";
import { EmptyState } from "@tavrix/components/empty-state/index";
import "@tavrix/components/empty-state/index.css";
import { Skeleton } from "@tavrix/components/skeleton/index";
import "@tavrix/components/skeleton/index.css";
import { Spinner as FreeSpinner } from "@tavrix/components/spinner/index";
import "@tavrix/components/spinner/index.css";
import { useT } from "@/lib/i18n";

/** offline: no connection · quiet: nobody waits on you · nothing: nothing created yet · crowded: too much open */
export type EmptyArt = "offline" | "quiet" | "nothing" | "crowded";

function EmptyIllustration({ art }: { art: EmptyArt }) {
  // The pictures are decoration next to the sentence that says it all: hidden from assistive tech.
  switch (art) {
    case "offline": return <FrostCloud background={false} followPointer={false} label="" />;
    case "quiet": return <GhostedChat label="" />;
    case "crowded": return <TabOverload label="" />;
    case "nothing": return <SideFolder label="" />;
  }
}

export function Empty({ message, text, action, art, compact, testId }: { message: string; text?: string; action?: ReactNode; art?: EmptyArt; compact?: boolean; testId?: string }) {
  return (
    <EmptyState
      className="hv-empty"
      data-art={art}
      data-compact={compact ? "" : undefined}
      bare={art == null}
      tall={art != null}
      icon={art == null ? null : <span className="hv-empty__art" aria-hidden="true"><EmptyIllustration art={art} /></span>}
      title={message}
      text={text}
      action={action}
      {...(testId != null ? { "data-testid": testId } : {})}
    />
  );
}

export type ErrorNext = { label: string; onSelect: () => void };

function isNextAction(node: ReactNode | ErrorNext): node is ErrorNext {
  return typeof node === "object" && node !== null && "onSelect" in node && !("type" in node);
}

/** Three lines, no more: what happened · why · the one thing to do about it (§8.8). */
export function ErrorState({ what, why, next, testId }: { what: string; why?: string; next?: ReactNode | ErrorNext; testId?: string }) {
  return (
    <div className="hv-error" role="alert" data-testid={testId}>
      <p className="hv-error__what">{what}</p>
      {why != null && <p className="hv-error__why">{why}</p>}
      {next != null && (
        isNextAction(next)
          ? <button type="button" className="hv-error__next" onClick={next.onSelect}>{next.label}</button>
          : <p className="hv-error__next-line">{next}</p>
      )}
    </div>
  );
}

/** Skeleton rows at the same height as the Row recipe (var(--hv-row) / var(--hv-row-touch)). */
export function Loading({ rows = 3, testId }: { rows?: number; testId?: string }) {
  const { t } = useT();
  return (
    <div className="hv-loading" role="status" aria-label={t("kit.loading")} data-testid={testId}>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} width="100%" height="var(--hv-kit-row)" />
      ))}
    </div>
  );
}

export function Spinner({ size, label, testId }: { size?: number; label?: string; testId?: string }) {
  const { t } = useT();
  return <FreeSpinner size={size} label={label ?? t("kit.loading")} data-testid={testId} />;
}
