import { NO_PANE_TABS, type PaneTabs } from "./pane-tabs.ts";

/** Each host owns a separate immutable tab snapshot. */
export function createHostPaneTabs() {
  const hosts = new Map<string, PaneTabs>();
  return {
    get: (host: string): PaneTabs => hosts.get(host) ?? NO_PANE_TABS,
    set: (host: string, tabs: PaneTabs): void => { hosts.set(host, tabs); },
  };
}
