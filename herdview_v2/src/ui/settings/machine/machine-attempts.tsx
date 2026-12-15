"use client";

/*
 * learn-10: the last 20 connection attempts of one machine, newest first (04-spec §5).
 *
 * The list is drawn from `lib/client/host-attempts.ts` and says only what an attempt is: how long ago, what was tried,
 * what came back. A method and a code are all that ever reach the store — a token that is not `[a-z0-9._-]` is kept as
 * `?` instead, which is why no address or path can appear in this list (the RPC law's "no host absolute path travels").
 */
import { TESTID } from "../../../../scripts/testids.ts";
import { compactAge } from "@/components/shell/AgentMark";
import type { HostAttempt } from "@/lib/client/host-attempts";
import { useT } from "@/lib/i18n";

export function MachineAttempts({ attempts, now = Date.now() }: { attempts: readonly HostAttempt[]; now?: number }) {
  const { t } = useT();
  if (attempts.length === 0) {
    return (
      <p data-testid={TESTID.settings.machineAttempts} className="text-(length:--aui-text-12) text-(--aui-text)">
        {t("settings.machine.attempts.none")}
      </p>
    );
  }
  return (
    <ol data-testid={TESTID.settings.machineAttempts} className="flex flex-col gap-1">
      {attempts.map((attempt) => (
        <li key={`${attempt.at}:${attempt.method}:${attempt.code}`} className="flex items-center gap-2 text-(length:--aui-text-12)">
          <span className="w-8 shrink-0 text-right text-(--aui-text) tabular-nums">{compactAge(attempt.at, now) ?? "—"}</span>
          <span className="min-w-0 flex-1 truncate text-(--aui-ink)">{attempt.method}</span>
          <span className="shrink-0 text-(--aui-text)">{attempt.code}</span>
        </li>
      ))}
    </ol>
  );
}
