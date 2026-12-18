"use client";

import { useT, type MessageKey } from "../../lib/i18n.ts";
import type { RouteView } from "../../lib/client/route.ts";

const TITLE: Record<RouteView, MessageKey> = {
  workspaces: "view.workspaces",
  agents: "view.agents",
  machines: "view.machines",
  insights: "view.insights",
  catalog: "view.catalog",
  search: "search.title",
};

/**
 * What a route shows until its own ticket lands: the view's name, through `t()`. Each screen ticket replaces
 * this on its page; nothing else imports it.
 */
export function ViewPlaceholder({ view, detail }: { view: RouteView; detail?: string }) {
  const { t } = useT();
  const title = t(TITLE[view]);
  return (
    <main data-view={view} className="p-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm opacity-70">{detail ?? t("route.loading", { view: title })}</p>
    </main>
  );
}
