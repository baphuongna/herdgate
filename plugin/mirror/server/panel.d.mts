// The mirror panel: the fleet as a few lines, drawn only from shapes the wire may carry.
export interface FleetRow { agent: string | null; status: string; pane: string; id: string; title: string; cwd: string }
export interface Fleet { herdr: string; takenAt: string; agents: FleetRow[]; panes: FleetRow[] }
/** The panel's lines: the room, Herdr's version and age, the first agents and panes; or the error and a retry note. */
export declare function drawFleet(fleet: Fleet | null | undefined, options?: { room?: string | null; ageMs?: number | null; error?: string | null }): string[];
/** `fleet.detail.result` arrives over the wire; keep only shapes the panel draws. */
export declare function sanitizeFleet(payload: unknown): Fleet;
