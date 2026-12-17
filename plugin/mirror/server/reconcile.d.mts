// Which remote panes a mirror workspace shows: a sidebar of the room, not a clone of it.
export declare const MIRROR_TAB_PREFIX: "M:";
/** Mirrored panes per room. */
export declare const MIRROR_CAP: 6;
export interface MirrorPane { id: string; agent?: string | null; status?: string }
/** Remote panes ranked for mirroring: agent panes first (working, then blocked, then the rest), then plain terminals; stable by pane id. */
export declare function rankPanes(panes: readonly MirrorPane[]): MirrorPane[];
export interface MirrorPlan { create: string[]; close: { tabId: string; paneId: string }[]; keep: string[] }
/** What to create, close and keep so the mirror workspace shows the top `cap` remote panes. */
export declare function planMirrors(remote: { panes?: readonly MirrorPane[] } | null | undefined, existingTabs: readonly { tabId: string; label: string }[], cap?: number): MirrorPlan;
/** The mirror workspace's label — the ownership marker. */
export declare function mirrorWorkspaceLabel(roomId: string | null | undefined): string;
/** The command line a fresh mirror tab runs, with the plugin's environment in it: the tab's shell has none of it. */
export declare function streamCommandLine(configDir: string, selfDir: string, paneId: string): string;
