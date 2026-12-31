// The controller of the agents plugin (D7): one object per parent pane that starts, watches and closes workers, and
// answers the CLI. The pure halves are exported; `controller()` binds them to a Herdr client, a registry and a pane.
import type { Store } from "./state.mjs";
import type { ErrorClass, Policy, ScheduledRetry } from "./policy.d.mts";
import type { TeamsConfig } from "./teams-config.d.mts";
import type { ReviewIndex } from "./review-index.d.mts";
import type { MilestoneRow } from "./milestone-index.d.mts";
import type { TeamMember } from "./tables.d.mts";
import type { HerdrClient } from "./herdr.d.mts";

/** The workflows one request may start, by the role names their workers get. */
export declare const workflows: { readonly advisor: readonly ["advisor"]; readonly committee: readonly ["rca", "critic"]; readonly handoff: readonly ["handoff"] };
/** A Supervisor's Pi loads herdgate's own extension only, by path; any other member gets no launch option. */
export declare function supervisorLaunch(worker: { role?: string | null }): { extension?: string };
export declare const TOOLS_CARD: string;
/** What a chooser may pick, from the owner's teams.json: appended to a Lead's and a Supervisor's card, "" for any other role. */
export declare function modelsCard(config: TeamsConfig | null | undefined, role: string): string;
/** A brief as text: BOM and CRLF removed, trimmed; anything empty, over 12 KiB or holding a control character is refused. */
export declare function briefText(text: unknown): string;
/** `briefText` of the UTF-8 file at an absolute local path. */
export declare function readBrief(path: string): string;
/** The attempt a provider error schedules on the request it ended, or null when the policy stops or it is no provider error. */
export declare function scheduleRetry(request: { id: string; policy: Policy | null; retry?: ScheduledRetry | RetryAttemptLike | null }, result: { kind?: string; error?: { class?: ErrorClass; resetAt?: string } } | null | undefined, now?: number): ScheduledRetry | null;
interface RetryAttemptLike { phase: "attempt"; n: number; of: string; counts: Partial<Record<ErrorClass, number>> }
/** The request after its retry chain stopped; the result the chain held back becomes its last word, queued for the parent. */
export declare function stopRetry<R extends Record<string, any>>(request: R, stopped: string): R;
/** `accept|reject|need evidence|defer`, then the parent's note; anything else is refused. */
export declare function parseVerdict(text: unknown): { decision: "accept" | "reject" | "need evidence" | "defer"; note: string };
/** `--request`: a request id (a UUID) or undefined; a malformed value is refused whether or not it names anything. */
export declare function requestRef(value: unknown): string | undefined;
/** The parent's own words for a `forget` (at most 500 characters); undefined when they gave none. */
export declare function parseForgetNote(text: unknown): string | undefined;
/** `--since`: an ISO time or date, a clock time today, or a span back from now — epoch milliseconds. */
export declare function parseTime(text: unknown): number;
/** An error's message, one line, secrets redacted, bounded; null when there is none. */
export declare function errorDetailOf(error: { message?: unknown } | null | undefined): string | null;
/** Whether `model` may run on `kind`: always `provider/model-id`, and for a non-Pi kind a provider that kind runs. */
export declare function validModelFor(kind: string | undefined, model: unknown): boolean;
/** A role profile for a member of `kind`: a non-Pi member takes the thinking level but never the Pi model. */
export declare function profileFor(profile?: Record<string, any>, kind?: string): Record<string, any>;
/** A worker's profile: agents.json's role profile and what was typed, or for a team member what `pickModel` decides. */
export declare function memberProfile(base: Record<string, any>, team: ({ create?: unknown; supervisor?: unknown; config?: TeamsConfig | null } & Record<string, unknown>) | null | undefined, options?: { kind?: string; model?: string | null; thinking?: string | null; chooser?: string }): Record<string, any>;

/** A JSON answer of the CLI, or a refusal of the same kind: the controller's methods each return one object. */
export type Answer = Record<string, any>;
/** The pane an operation places from: the CLI caller's own, or the recorded parent of a worker a sweep continues. */
export interface Placement { pane?: string; workspace?: string; tab?: string; terminal?: string; session?: string }
export interface ControllerOptions {
  /** The terminal the caller is placed in: what the answers are scoped to. */
  scope?: string;
  /** Asks the system runner to work; injected in tests, a detached runner otherwise. */
  runner?: () => Promise<unknown>;
  sleep?: (ms: number) => Promise<unknown>;
}
export interface Controller {
  /** Where this controller places what it starts (the caller's pane); null when the caller is in none. */
  readonly placement: { pane: string; workspace: string | undefined; tab: string | undefined; terminal: string } | null;
  /** The same controller placed elsewhere: an approved `lead`/`supervisor` runs where it was requested. */
  at(place: Placement): Controller;
  /** The registry's answer for one worker (`ref`) or the caller's own workers: online, or offline with the reason. */
  status(ref?: string): Promise<Answer>;
  start(mode: string, text: string, options?: Record<string, any>): Promise<Answer>;
  /** One command run on a worker's request: `send`, `verdict`, `verify`, `forget`, … as the CLI spells them. */
  run(command: string, ref: string | undefined, value: unknown, options?: Record<string, any>): Promise<Answer>;
  report(ref: string, requestId?: string): Promise<Answer>;
  trace(ref: string, options?: { requestId?: string; cursor?: string; limit?: number }): Promise<Answer>;
  results(options?: { all?: boolean; verify?: boolean; worker?: string; request?: string }): Promise<Answer>;
  reply(ref: string, requestId: string, options?: { full?: boolean }): Promise<Answer>;
  recall(ref: string, options?: Record<string, any>): Promise<Answer>;
  verdict(ref: string, value: unknown, options?: { requestId?: string }): Promise<Answer>;
  history(ref: string, options?: { since?: number }): Promise<Answer>;
  /** The checkout's `diff` or `log`, bounded; a base that reads as a Git option is refused. */
  view(command: string, ref: string, options?: { stat?: boolean; base?: string; n?: number }): Promise<Answer>;
  verify(ref: string, command?: string[], options?: { attach?: unknown; request?: string }): Promise<Answer>;
  gc(options?: { dryRun?: boolean }): Promise<Answer>;
  snap(ref: string, options?: { action?: "take" | string; seq?: number }): Promise<Answer>;
  forget(ref: string, options?: { requestId?: string; note?: string; dryRun?: boolean }): Promise<Answer>;
  forgetDead(options?: { note?: string; dryRun?: boolean }): Promise<Answer>;
  /** One pass over the registry and the live panes: reads what answered, steers what waits, closes what is gone. */
  reconcile(raw: unknown): Promise<void>;
  /** One page of the review index of this host (see review-index.mjs); read-only. */
  reviewIndex(options?: { cursor?: string; limit?: number }): ReviewIndex;
  /** Every moment the records actually date, oldest first (see milestone-index.mjs); read-only. */
  milestoneIndex(): { rows: MilestoneRow[]; source: { workers: number; reports: number; skipped: number } };
  readonly team: {
    lead(name: string, text: string, options?: Record<string, any>): Promise<Answer>;
    supervisor(name: string, goal: string, options?: Record<string, any>): Promise<Answer>;
    /** Delivers the messages waiting between members; `only` narrows it to one member. */
    pump(options?: { only?: string | null }): Promise<{ delivered: any[]; routed: any[]; timers: any }>;
    /** The members' status and kind by id. */
    statuses(): Map<string, { status: any; kind: string }>;
    interrupt(memberId: string): Promise<Answer>;
    stop(memberId: string): Promise<Answer>;
    /** The owner's teams.json as approved (the default until one is). */
    config(): TeamsConfig;
    setPaused(memberId: string, paused: boolean): boolean;
    member(memberId: string): TeamMember | undefined;
    retire(memberId: string, options?: { reason?: string }): Promise<Answer>;
    /** The handoffs started for the Lead's Peers once it was released. */
    release(leadId: string): Promise<Answer[]>;
    gc(options?: { dryRun?: boolean; now?: number }): Promise<{ dryRun: boolean; items: Record<string, any>[] }>;
    /** The registry record of a member, or null. */
    worker(memberId: string): Record<string, any> | null;
  };
}
/** The controller of the pane `selection` names, answering for `scope`; a new one per call, reading the same registry. */
export declare function controller(herdr: HerdrClient, store: Store, dirs: { state: string; config: string }, selection: Placement, options?: ControllerOptions): Controller;
