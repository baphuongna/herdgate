// The admin page's model, in plain functions: the reading and formatting rules, shared by the page and its tests.
// Every function reads what it needs and tolerates the rest being absent: a missing value renders as "—" or "?".
export declare const POLL_MS: 4000;
export declare const EVENT_VIEW_CAP: 500;
export declare const KIND_LABEL: Record<string, string>;
export interface SignKey { kid?: string; name?: string; at?: string; lastUsedAt?: string; [key: string]: unknown }
export interface Device { id?: string; name?: string; roomName?: string; scope?: string; legs?: string[]; signKeys?: SignKey[]; keyOnly?: boolean; lastUsedAt?: string; [key: string]: unknown }
export interface Room { id?: string; name?: string; host?: { name?: string; version?: string; e2eFp?: string } | null; connected?: boolean; devices?: { total?: number }; [key: string]: unknown }
export interface Health { refused?: { total?: number; blocked?: number; hello?: number; timeout?: number; rate?: number } | null; blockedNow?: number; node?: string; [key: string]: unknown }
export interface Gate { version?: string; uptimeSec?: number; startedAt?: string; blocked?: { key?: string; until?: number; leftMs?: number }[]; ssh?: { enabled?: boolean; publicPort?: number | string; hostKeyFp?: string | null } | null; push?: boolean; web?: boolean; health?: Health | null; [key: string]: unknown }
export interface AdminEvent { seq: number; [key: string]: unknown }
/** A name as the owner may give one: trimmed, at most 64 characters, no control characters; null otherwise. */
export declare function validateName(raw: unknown): string | null;
/** Case-, accent- and đ-insensitive containment; an empty query matches everything. */
export declare function matches(query: unknown, ...fields: unknown[]): boolean;
export declare function filterDevices<T extends Device>(devices: readonly T[] | null | undefined, query: unknown): T[];
export declare function filterRooms<T extends Room>(rooms: readonly T[] | null | undefined, query: unknown): T[];
export declare function fmtDuration(sec: unknown): string;
export declare function fmtClock(iso: unknown): string;
export declare function fmtDateTime(iso: unknown): string;
export declare function lastSeenText(lastSeen: { at?: number; leg?: string } | null | undefined, now?: number): string;
export declare function legsText(d: Device | null | undefined): string;
/** Whether an event line names who did it ("… by <who>"). */
export declare function isOwnerAction(line: unknown): boolean;
/** The events of both lists by `seq`, newest `cap` kept; an incoming entry without a numeric `seq` is ignored, not thrown. */
export declare function mergeEvents(existing: readonly AdminEvent[] | null | undefined, incoming: readonly unknown[] | null | undefined, cap?: number): AdminEvent[];
/** What an admin API failure says to the owner, in Vietnamese, by status. */
export declare function errorText(status: unknown, body: { error?: string } | null | undefined): string;
export declare function removeRoomText(room: Room | null | undefined): string;
export declare function withdrawText(d: Device | null | undefined): string;
export declare function revokeText(d: Device | null | undefined): string;
/** The poll period while the page is visible and signed in; 0 stops the poll. */
export declare function pollIntervalMs(state: { visible?: unknown; signedIn?: unknown }): number;
export interface Card { label: string; value: number; note: string }
export declare function countCards(o: { counts?: Record<string, unknown> } | null | undefined): Card[];
/** The gate's facts as label and value rows. */
export declare function gateFacts(g: Gate | null | undefined): [string, string][];
/** A fingerprint in the one shape (`SHA256:` + 43 base64 characters) as it is; "—" for anything else. */
export declare function fingerprintText(fp: unknown): string;
/** The line under a host's name in the rooms table: its E2E key, as `herdgate status` prints it on that machine; null when the host said nothing. */
export declare function hostKeyText(fp: unknown): string | null;
export declare function blockedText(key: unknown): { kind: string; what: string; device?: string };
export declare function refusalText(h: Health | null | undefined): string;
export declare function roomStateText(r: Room | null | undefined): string;
export declare function scopeLabel(scope: unknown): string;
export declare function signKeyCount(d: Device | null | undefined): number;
export declare function identityText(d: Device | null | undefined): string;
export declare function signKeyName(key: SignKey | null | undefined): string;
export declare function lastUsedText(lastUsedAt: unknown): string;
export declare function signKeyLines(d: Device | null | undefined): { kid: string; name: string; created: string; lastUsed: string }[];
export declare function forgetText(key: SignKey | null | undefined, device: Device | null | undefined): string;
export declare function lastCredentialText(device: Device | null | undefined): string;
