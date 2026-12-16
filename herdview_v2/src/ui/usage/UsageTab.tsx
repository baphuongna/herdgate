"use client";

/*
 * The Usage tab (usage-quota 04, 02-spec §4): the machine's quota accounts, one block each — the account it was read
 * from (S4), two bars at most (S7), every status in one line (S9) — under a line naming the machine (a switch when the
 * fleet has more than one) with "read 2 min ago" and a "Read again". Pure drawing: `quotaView` (./quota-view.ts)
 * decides every word; `useQuota` (./use-quota.ts) reads at most once a minute while this tab is mounted (S11); the
 * one clock here re-words the reset lines every 30 s (S8). Bars are the kit-borrowed two-element `Meter`
 * (./figures.tsx); tokens: `--aui-ink`, `--aui-muted`, `--aui-border`, the fill by tone.
 * Test: test/ui/usage-quota-firefox.mjs (width measured at 1440 and at the narrowest desktop that keeps the panel).
 */
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useHosts } from "@/lib/client/hosts";
import { useLang, useT } from "@/lib/i18n";
import { useClock } from "../agents/evidence/use-clock.ts";
import { Meter } from "./figures.tsx";
import { hostChoices, quotaView, type AccountView, type WindowView } from "./quota-view.ts";
import { useQuota } from "./use-quota.ts";

/** S11: the reset words move every 30 s while the tab is shown. */
const TICK_MS = 30_000;
const META = "text-(length:--aui-text-12) leading-4 text-(--aui-muted)";
const VALUE = "text-(length:--aui-text-13) leading-5 font-semibold text-(--aui-ink)";
const TAB = "h-6 max-w-full truncate rounded-(--aui-radius-sm) px-2 font-medium text-(length:--aui-text-12) transition-colors inline-flex items-center";
/** The "· live" mark beside a title (a module constant: the copy scanner reads templates inside JSX as words). */
const LIVE = `shrink-0 whitespace-nowrap ${META}`;

export function UsageTab() {
  const { t, lang } = useT();
  const fleet = useHosts();
  const choices = hostChoices(fleet.hosts, t("explorer4.localHost"));
  const [chosenHost, pickHost] = useState<string | null>(null);
  const hostId = chosenHost !== null && choices.some((choice) => choice.id === chosenHost) ? chosenHost : fleet.active.id;
  const session = fleet.hosts.find((host) => host.id === hostId) ?? fleet.active;
  const state = useQuota({ session, host: hostId, enabled: true });
  const now = useClock(TICK_MS, true);
  const view = state.quota ? quotaView(t, state.quota, now, lang) : null;
  const label = choices.find((choice) => choice.id === hostId)?.label ?? hostId;

  return (
    <section data-testid={TESTID.usage.tab} data-host={hostId}  className="flex min-h-0 h-full flex-col">
      <div  className="gap-2 flex shrink-0 items-center px-3 py-1.5 border-b border-(--aui-border)">
        {choices.length > 1 ? (
          <div role="tablist" aria-label={t("workbench.rightPanel")} data-testid={TESTID.usage.hostSwitch}  className="min-w-0 flex gap-0.5 items-center overflow-hidden">
            {choices.map((choice) => (
              <button
                type="button"
                role="tab"
                key={choice.id}
                aria-selected={choice.id === hostId}
                data-host={choice.id}
                onClick={() => pickHost(choice.id)}
                 className={`${TAB} ${choice.id === hostId ? "bg-(--aui-surface) text-(--aui-ink) shadow-(--aui-shadow-card)" : "text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"}`}
              >
                {choice.label}
              </button>
            ))}
          </div>
        ) : (
          <span data-testid={TESTID.usage.host} title={label} className={`truncate min-w-0 ${VALUE}`}>
            {label}
          </span>
        )}
        <span  className={`shrink-0 ml-auto flex gap-2 items-center tabular-nums ${META}`}>
          {state.loading ? (
            <span>{t("ux.quota.reading")}</span>
          ) : view ? (
            <span data-testid={TESTID.usage.read}>{t("ux.quota.readAgo", { ago: view.readAgo })}</span>
          ) : null}
          <button
            type="button"
            data-testid={TESTID.usage.refresh}
            onClick={state.refresh}
             className="px-1.5 py-0.5 rounded-(--aui-radius-sm) font-medium text-(length:--aui-text-12) text-(--aui-muted) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
          >
            {t("ux.quota.readAgain")}
          </button>
        </span>
      </div>
      <div  className="overflow-y-auto flex-1 min-h-0 px-3 py-2">
        {state.error ? (
          <p data-testid={TESTID.usage.status} data-status="unavailable"  className={`m-0 ${META}`}>
            {t("ux.quota.unavailable")} {state.error}
          </p>
        ) : null}
        {view && view.groups.length === 0 ? <p  className={`m-0 ${META}`}>{t("ux.quota.empty")}</p> : null}
        {view?.groups.map((group) => (
          <section key={group.agent}  className="mb-3 last:mb-0">
            <h4  className="m-0 mb-1.5 font-semibold tracking-wide uppercase text-(length:--aui-text-12) text-(--aui-muted)">{group.word}</h4>
            <ul  className="m-0 p-0 gap-2.5 list-none flex flex-col">
              {group.accounts.map((account) => (
                <li key={account.key}>
                  <AccountBlock account={account} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}

function AccountBlock({ account }: { account: AccountView }) {
  const { t } = useT();
  return (
    <div data-testid={TESTID.usage.account} data-source={account.source} data-status={account.status.kind} data-live={account.live ? "" : undefined}  className="gap-1 flex flex-col">
      <div  className="gap-1.5 flex text-(length:--aui-text-13) leading-5 items-baseline">
        <span  title={account.title} className={`truncate min-w-0 ${VALUE}`}>
          {account.title}
        </span>
        {account.live ? <span className={LIVE}>{"\u00a0· "}{t("ux.quota.live")}</span> : null}
      </div>
      {account.bars.map((window) => (
        <WindowBar key={window.id} window={window} />
      ))}
      {account.lines.map((window) => (
        <p key={window.id} data-testid={TESTID.usage.window} data-window={window.id}  className={`m-0 ${META} tabular-nums`}>
          {window.label}
          {"\u00a0· "}
          <span  className="text-(--aui-ink)">{window.percent ?? t("ux.quota.unknown")}</span>
          {window.reset ? (
            <>
              {"\u00a0· "}
              {window.reset}
            </>
          ) : null}
        </p>
      ))}
      {account.status.line ? (
        <p data-testid={TESTID.usage.status} data-status={account.status.kind}  className={`m-0 ${META}`}>
          {account.status.line}
        </p>
      ) : null}
    </div>
  );
}

/** One window as the spec draws it: the symbol, the bar, then the percent and the reset words under it. */
function WindowBar({ window }: { window: WindowView }) {
  const { t } = useT();
  const said = window.percent ?? t("ux.quota.unknown");
  return (
    <div data-testid={TESTID.usage.window} data-window={window.id}  className="flex flex-col gap-0">
      <div  className="gap-2 flex items-center">
        <span  className={`shrink-0 w-6 ${META}`}>{window.label}</span>
        <Meter ratio={window.widthPct === null ? null : window.widthPct / 100} tone={window.tone} label={`${window.label} ${said}`} />
      </div>
      <p  className={`m-0 pl-8 ${META} tabular-nums`}>
        <span  className="text-(--aui-ink)">{said}</span>
        {window.reset ? (
          <>
            {"\u00a0· "}
            {window.reset}
          </>
        ) : null}
      </p>
    </div>
  );
}
