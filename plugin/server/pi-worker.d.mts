export type JobState = 'queued' | 'running' | 'replied' | 'failed' | 'canceled' | 'unknown';

export interface JobRecord {
  v: 1;
  id: string;
  /** A model prompt, a shell command (a run job), or both: whichever is present is well-formed. */
  prompt?: string;
  run?: string;
  ts: number;
  state: JobState;
  /** Routing key resolved against the host's workspaces.json allowlist. */
  workspace?: string;
  /** Who asked: the principal a run job runs as. */
  principal?: string;
  sessionId?: string;
  reason?: string;
  requestEntryId?: string;
  responseEntryId?: string;
}

/** The answer for a device: the record without `v`, the prompt and the command. */
export interface PublicJob {
  id?: string;
  state: JobState;
  ts?: number;
  reason?: string;
  workspace?: string;
  principal?: string;
  sessionId?: string;
  requestEntryId?: string;
  responseEntryId?: string;
}

export const JOB_ID: RegExp;
export const MAX_PROMPT: number;
/** Admission bound for one shell command (run jobs). */
export const MAX_RUN: number;
export const MAX_PENDING: number;
/** Oldest Pi release the experiments are verified against (floor, not a pin). */
export const MIN_PI_VERSION: string;
export function versionAtLeast(version: string, min?: string): boolean;
export function workerBase(env?: Record<string, string | undefined>): string;
export function jobsFile(base: string): string;
/** Routing key a device may reference; paths never cross the wire. */
export const WORKSPACE_NAME: RegExp;
export function workspacesFile(base: string): string;
/** Owner-curated name -> absolute workspace path. Missing/corrupt -> empty map. */
export function readWorkspaces(base: string): Map<string, string>;
export function validJob(job: unknown): JobRecord | null;
export function readJobs(file: string): Map<string, JobRecord>;
export function appendJob(file: string, job: JobRecord): void;
export function publicJob(job: JobRecord | null): PublicJob;
export function queueDepth(jobs: Map<string, JobRecord>): { queued: number; running: number };
export function scheduledRunId(scheduleId: string, bucket: number): string;
export interface Heartbeat {
  v: 1;
  ts: number;
  source: string;
  [key: string]: unknown;
}
export function heartbeatPath(base: string): string;
export function writeHeartbeat(base: string, entry: Heartbeat): void;
export function readHeartbeat(base: string): Heartbeat | null;
