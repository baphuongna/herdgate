"use client";

/*
 * What every Git panel shares (ticket 09): the repo path, the "can this device act" flag, a version that makes every read
 * query read again after a write, and `act`, which runs one write, toasts what git said (or the cause it failed for) and
 * reports whether it worked. Built from kit toast. Reads go through the unchanged `ui/git/useGit.ts`.
 */
import { Button } from "@tavrix/components/button";
import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "@/components/kit";
import { useHost } from "@/lib/client/hosts";
import { knownGitError } from "@/lib/client/git";
import { type Translator, useT } from "@/lib/i18n";
import { readGitOutcome, type GitMethod } from "@/lib/protocol/git";
import { type GitFailure, type GitLoad, gitCall, useGitAction } from "@/ui/git/useGit";

/** The cause of a failure in words: a sentence for a code we know, otherwise what git itself said. */
export function gitFailureText(t: Translator["t"], failure: GitFailure): string {
  const known = knownGitError(failure.code);
  const said = failure.message.trim();
  if (known) return said && known !== "forbidden" && known !== "scope" && known !== "frame_too_large" ? `${t(`git.error.${known}`)} ${said}` : t(`git.error.${known}`);
  return said || t("git.error.generic");
}

export interface GitCtx {
  path: string;
  canAct: boolean;
  version: number;
  busy: string | null;
  bump: () => void;
  call: (method: GitMethod, params?: Record<string, unknown>) => Promise<unknown>;
  /** Runs a write. Returns true when git did it; a failure is toasted with its cause. */
  act: (label: string, method: GitMethod, params?: Record<string, unknown>, done?: string) => Promise<boolean>;
}

const gitVersions = new Map<string, number>();
const gitListeners = new Set<() => void>();
const subscribeGitVersion = (fn: () => void) => { gitListeners.add(fn); return () => { gitListeners.delete(fn); }; };
const bumpGitPath = (path: string) => {
  gitVersions.set(path, (gitVersions.get(path) ?? 0) + 1);
  for (const fn of gitListeners) fn();
};

export function useGitCtx(path: string): GitCtx {
  const { t } = useT();
  const session = useHost();
  const version = useSyncExternalStore(
    subscribeGitVersion,
    () => gitVersions.get(path) ?? 0,
    () => 0,
  );
  const bump = useCallback(() => bumpGitPath(path), [path]);
  const { busy, run } = useGitAction(bump);
  const call = useCallback((method: GitMethod, params: Record<string, unknown> = {}) => gitCall(session, method, path, params), [session, path]);
  const act = useCallback(async (label: string, method: GitMethod, params: Record<string, unknown> = {}, done?: string): Promise<boolean> => {
    try {
      const raw = await run(label, () => gitCall(session, method, path, params));
      const said = readGitOutcome(raw).message.trim();
      toast({ tone: "ok", message: done ?? (said || label) });
      return true;
    } catch (failure) {
      toast({ tone: "danger", message: gitFailureText(t, failure as GitFailure) });
      return false;
    }
  }, [run, session, path, t]);
  return useMemo(() => ({ path, canAct: session.canAct, version, busy, bump, call, act }), [path, session.canAct, version, busy, bump, call, act]);
}

/** The loading / unavailable / error line a query shows until it has data; null once there is data. */
export function LoadGate<T>({ load, children }: { load: GitLoad<T>; children: (data: T) => ReactNode }) {
  const { t } = useT();
  if (load.phase === "loading") return <p role="status" aria-busy="true" className="p-3 text-sm text-(--aui-muted)">{t("files.loading")}</p>;
  if (load.phase === "unavailable") return <div role="status" className="p-3 text-sm"><p className="font-medium">{t("git.unavailable")}</p><p className="text-(--aui-muted)">{t("git.unavailableHint")}</p></div>;
  if (load.phase === "error") return <div role="alert" className="p-3 text-sm"><p className="font-medium">{t("git.loadFailed")}</p><p className="text-(--aui-muted)">{gitFailureText(t, load.failure)}</p></div>;
  return <>{children(load.data)}</>;
}

/** A write button: locked on a read-only device and while another write runs. */
export function ActButton({ ctx, label, onPress, variant = "secondary", testId, disabled }: {
  ctx: GitCtx; label: string; onPress: () => void; variant?: "primary" | "secondary" | "ghost" | "destructive"; testId?: string; disabled?: boolean;
}) {
  return (
    <Button size="sm" variant={variant} className="pointer-coarse:min-h-11" disabled={!ctx.canAct || ctx.busy !== null || disabled} onClick={onPress} data-testid={testId}>{label}</Button>
  );
}

export const ageText = (t: Translator["t"], age: { unit: "now" | "m" | "h" | "d" | "y"; n: number }): string => t(`git.age.${age.unit}`, { n: age.n });
