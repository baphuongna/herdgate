// Release evidence, kept on the host that published: one file per release, a bounded record of what each step
// compared and concluded. Nothing here publishes, deploys, restarts or changes a pin — steps only read.
import type { SpawnSyncReturns } from "node:child_process";

export type Env = Record<string, string | undefined>;
export declare const SCHEMA: "herdgate.release-proof.v1";
export declare const MAX_RECORD_BYTES: 262144;
export declare const MAX_FACTS: 40;
export declare const MAX_FACT_VALUE: 240;
export type Step = "bump" | "tag" | "package" | "registry" | "deploy" | "probe";
export type Status = "pass" | "fail" | "pending" | "skipped";
export type SourceKind = "git" | "npm" | "tarball" | "file" | "systemd" | "http" | "owner" | "suite";
export declare const STEPS: readonly Step[];
export declare const STATUSES: readonly Status[];
export declare const SOURCE_KINDS: readonly SourceKind[];
/** A value the store refuses; the message names the field and the rule. */
export declare class InputError extends Error {}
export declare const isCommit: (v: unknown) => boolean;
export declare const isVersion: (v: unknown) => boolean;
export declare const isReleaseId: (v: unknown) => boolean;
export declare const isEnvironment: (v: unknown) => boolean;
export declare const isUnit: (v: unknown) => boolean;
export declare const isHost: (v: unknown) => boolean;
export declare const isTag: (v: unknown) => boolean;
export declare const isPackage: (v: unknown) => boolean;
/** `rel_<commit 7>_<version>`; refuses a commit or version of another shape. */
export declare function releaseId(commit: string, version: string): string;
/** `XDG_STATE_HOME` (or the platform default) + `herdgate/release-proof`. */
export declare function stateDir(env?: Env, platform?: string, home?: string): string;
export declare function recordsDir(env?: Env, platform?: string, home?: string): string;
export declare function recordFile(id: string, env?: Env, platform?: string, home?: string): string;
/** Text that may sit in a record: short, on one line, without a secret or an absolute path. */
export declare function assertText<T extends string>(where: string, value: T, max?: number): T;
export type FactValue = string | number | boolean | null;
export type Facts = Record<string, FactValue>;
/** A flat map of printable scalars: 40 keys at most, values short and path-free; absent facts are `{}`. */
export declare function assertFacts(where: string, facts: unknown): Facts;
export interface StepProof {
  step: Step;
  status: Status;
  at: string;
  durationMs: number;
  expected: string | null;
  observed: string | null;
  source: { kind: SourceKind; ref: string };
  /** Required by a `skipped` or `pending` step: why. */
  note: string | null;
  facts: Facts;
}
/** One restart of one unit, with the approval that allowed it and its probe. */
export interface DeployRecord {
  deployId: string;
  environment: string;
  at: string;
  unit: string;
  facts: Facts;
  ownerApproval: { by: string; at: string; note: string } | null;
  rollbackOf: string | null;
  probe: "pass" | "fail" | "pending";
}
export interface ReleaseRecord {
  schema: typeof SCHEMA;
  releaseId: string;
  repo: { origin: string; commit: string; tag: string; package: string; version: string };
  firstRecordedAt: string;
  updatedAt: string;
  /** History stays: a second proof of a step is appended. */
  steps: StepProof[];
  deploys: DeployRecord[];
}
/** Each `assert*` takes a record as read (anything) and answers it as the store keeps it, or throws `InputError`. */
export declare function assertStepProof(step: Record<string, any>): StepProof;
export declare function assertDeployRecord(deploy: Record<string, any>): DeployRecord;
/** A remote URL only: no local path, SCP user prefix, userinfo, query or fragment. */
export declare function assertOrigin(origin: string): string;
export declare function assertRecord(record: Record<string, any>): ReleaseRecord;
export declare function newRecord(input: { origin?: string | null; commit: string; tag: string; package: string; version: string; at: string }): ReleaseRecord;
/** The newest proof of a step; never a merge of two. */
export declare const latestStep: (record: ReleaseRecord, step: Step) => StepProof | null;
export interface StoreOptions { env?: Env; platform?: string; home?: string }
/** One record, read behind the writer's limits: a symlink, a directory or an oversized file is not read as one. */
export declare function read(id: string, options?: StoreOptions): ReleaseRecord;
/** Validates the record, writes it whole (a temporary file, then a rename) and answers its path. */
export declare function write(record: Record<string, any>, options?: StoreOptions): string;
export declare function append(id: string, evidence: { steps?: Record<string, any>[]; deploys?: Record<string, any>[]; at: string }, options?: StoreOptions): { record: ReleaseRecord; file: string };
/** A page of records, newest first; `nextCursor` is null at the end. */
export declare function list(page?: { cursor?: string | null; limit?: number }, options?: StoreOptions): { records: ReleaseRecord[]; nextCursor: string | null };
export declare const show: typeof read;
export type Serving = { serving: true; deploy: DeployRecord; probe: StepProof } | { serving: false; why: string };
/** What the record says is live: the deploy the owner approved whose later probe passed, when every required step did. */
export declare function serving(record: ReleaseRecord | null | undefined): Serving;
/** One proof as the store keeps it: `pass` when expected matched observed, unless the caller says otherwise. */
export declare function evaluateStep(step: string, evidence: { at: string; durationMs?: number; source: { kind: string; ref: string }; expected?: string | null; observed?: string | null; matches?: boolean; status?: string; note?: string | null; facts?: Facts }): StepProof;
/** A local remote made defensible (GitHub, GitLab, …) as a remote URL; null when there is no such mapping. */
export declare function normalizeOrigin(raw: unknown): string | null;
/** What every step hands its runner: the directory, the time limit, and the scratch directory it may write to. */
export interface RunnerOptions { cwd: string; timeout: number; scratch?: string }
/** What the steps read of a run: its exit status and output; a child-process result is one. */
export interface RunnerResult { status: number | null; stdout?: string; stderr?: string; error?: Error | null }
export type Runner = (cmd: string, args: string[], options: RunnerOptions) => RunnerResult;
export type SpawnRunner = (cmd: string, args: string[], options: RunnerOptions) => SpawnSyncReturns<string>;
/** A child-process runner with the user's environment, minus what would make a step's read depend on the host. */
export declare function makeRunner(env?: Env): SpawnRunner;
/** Why a deploy may not be approved yet: each required step or suite that is missing or has not passed; empty when none. */
export declare function approveBlockers(record: ReleaseRecord): string[];
/** The bytes of a regular file at most `max` long; never follows a symlink. */
export declare function boundedFile(path: string, max: number): Buffer;
export interface ProveOptions {
  /** The record to prove; when absent it is read by `releaseId`. */
  record?: ReleaseRecord;
  releaseId?: string;
  /** One of STEPS; anything else is refused before anything runs. */
  step: string;
  runner: Runner;
  at?: string;
  inputs?: Record<string, unknown>;
  env?: Env;
  home?: string;
  now?: () => number;
  history?: ReleaseRecord[];
}
/** Runs the step's readers and answers the record with the proofs appended. */
export declare function prove(options: ProveOptions): Promise<{ record: ReleaseRecord; proofs: StepProof[] }>;
/** 0 when every step passed, 1 when one failed, 3 when one is pending or missing. */
export declare function exitCode(record: ReleaseRecord): number;
/** Writes `record` over `initial` unless another writer got there first (then: "stale", retry). */
export declare function save(initial: ReleaseRecord, record: ReleaseRecord, ctx: StoreOptions): { record: ReleaseRecord; existing: ReleaseRecord | null };
export interface CliIO { log(line: string): void; error(line: string): void }
/** `herdgate release <command …>`: the process's exit code. */
export declare function run(args: string[], env?: Env, io?: CliIO, runner?: Runner): Promise<number>;
