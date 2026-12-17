// How a Windows install may update: by semver precedence, on the policy the environment names, with a history of attempts.
export declare const HISTORY_FILE: "update-history.jsonl";
export interface SemVer { major: number; minor: number; patch: number; prerelease: string[] }
/** A version as `major.minor.patch[-prerelease]`, or null when it does not parse. */
export declare function parseVersion(value: unknown): SemVer | null;
/** Semver precedence: -1, 0 or 1; null when either side does not parse. */
export declare function compareVersions(a: unknown, b: unknown): -1 | 0 | 1 | null;
export declare function relation(installed: unknown, latest: unknown): "behind" | "ahead" | "same" | "unknown";
/** `auto` only when the environment says so; `notify` otherwise. */
export declare function policyFromEnv(env: Record<string, string | undefined> | null | undefined): "auto" | "notify";
export interface HistoryEntry { at: string; from: unknown; to: unknown; relation: unknown; action: unknown; host?: string }
/** Appends one attempt to `<stateDir>/update-history.jsonl` and answers the entry as written. */
export declare function appendHistory(stateDir: string, record: Record<string, unknown>): HistoryEntry;
