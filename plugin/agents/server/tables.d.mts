import type { DatabaseSync } from "node:sqlite";
type Db = DatabaseSync;

export declare const SCHEMA: string;
export declare function ensureTables(db: Db): void;
export declare function canonical(value: unknown): string;

export interface Turn {
  id: string; member: string; seq: number; cause: string; causeMsgs: string[]; label: string | null; state: string; outcome: string | null;
  proof: Record<string, unknown> | null; replyRef: string | null; gate: unknown; delivery: { phase: string; outcome: string | null } | null;
  snapshot: unknown; startedAt: number | null; endedAt: number | null;
}
export declare function labelOf(text: unknown): string | null;
export declare function turnOf(worker: any): Omit<Turn, "seq" | "gate"> | null;
export declare function syncTurn(db: Db, worker: any, rev: number): boolean;
export declare function getTurn(db: Db, id: string): Turn | undefined;
export declare function turnsOf(db: Db, member: string): Turn[];

export interface Message { msgId: string; chain: string; hop: number; from: string; to: string; kind: string; bodyRef: string | null; state: string;
  deadline: number | null; causeTurn: string | null; priority: number; createdAt: number; updatedAt: number;
  body: string | null; meta: Record<string, any>; sentAt: number | null; dueAt: number | null; blockingUntil: number | null; answerTo: string | null }
export declare const MESSAGE_KINDS: string[];
export declare const ENVELOPE_MARK: RegExp;
export declare function envelopeIds(text: unknown): string[];
export declare function decodeMessage(row: any): Message;
export declare function putMessage(db: Db, message: { msgId?: string; chain?: string; hop?: number; from: string; to: string; kind: string; bodyRef?: string | null;
  deadline?: number | null; causeTurn?: string | null; priority?: number; body?: string | null; meta?: unknown; dueAt?: number | null; answerTo?: string | null;
  state?: "queued" | "rejected"; now?: number }): string;
export declare function getMessage(db: Db, msgId: string): Message | undefined;
export declare function moveMessage(db: Db, msgId: string, from: string, to: string, now?: number): boolean;
export declare function terminalMessage(state: string): boolean;

export interface Approval { id: string; action: unknown; actionHash: string; requestedBy: string; state: string; codeHash: string | null;
  decidedBy: string | null; decidedVia: string | null; createdAt: number; expiresAt: number; decidedAt: number | null }
export declare const APPROVAL_TTL_MS: number;
export declare function requestApproval(db: Db, request: { action: unknown; requestedBy: string; code?: string | null; now?: number; ttlMs?: number }): string;
export declare function getApproval(db: Db, id: string): Approval | undefined;
export declare function decideApproval(db: Db, id: string, decision: { approve: boolean; action?: unknown; by: string; via: string; now?: number }): string;
export declare function codeMatches(db: Db, id: string, code: unknown): boolean;
export declare const CODE_ALPHABET: string;
export declare const CODE_TTL_MS: number;
export declare const CONFIRM_FAILURES_MAX: number;
export declare function expireApprovals(db: Db, now?: number): number;
export declare function issueCode(db: Db, id: string, options?: { now?: number; ttlMs?: number; random?: (n: number) => Uint8Array }): { id: string; code: string; expiresAt: number };
export declare function approvalByCode(db: Db, code: unknown, now?: number): any;
export declare function consumeCode(db: Db, id: string): void;
export declare function confirmLocked(db: Db, now?: number, max?: number): boolean;
export declare function recordConfirmFailure(db: Db, by: string, now?: number): void;
export declare function listApprovals(db: Db, options?: { all?: boolean; now?: number; limit?: number }): ApprovalView[];
export declare function recordApprovalResult(db: Db, id: string, result: unknown): void;
export interface ApprovalView { id: string; action: { command: string; args: string[]; options?: Record<string, unknown> }; actionHash: string; requestedBy: string;
  state: "pending" | "approved" | "executed" | "rejected" | "expired"; decidedBy: string | null; decidedVia: string | null; createdAt: number; expiresAt: number;
  decidedAt: number | null; codeActive: boolean; codeExpiresAt: number | null; result: { ok: boolean; output?: string } | null }
export declare function markExecuted(db: Db, id: string, now?: number): boolean;

export interface Event { id: number; kind: string; subject: string; epoch: string; payload: any; createdAt: number; leaseHolder: string | null;
  leaseUntil: number | null; attempts: number; handledAt: number | null; result: any; error: string | null }
export declare function raiseEvent(db: Db, event: { kind: string; subject: string; epoch?: string | number; payload?: unknown; now?: number }): boolean;
export declare function decodeEventRow(row: any): Event;
export declare function getEvent(db: Db, id: number): Event | undefined;
export declare function leaseEvent(db: Db, lease: { holder: string; kinds: string[]; leaseMs?: number; now?: number }): Event | null;
export declare function finishEvent(db: Db, id: number, holder: string, outcome?: { result?: unknown; error?: string | null; now?: number }): boolean;
export declare function releaseEvent(db: Db, id: number, holder: string, options?: { error?: string | null; retryMs?: number; now?: number }): boolean;

export interface Artifact { id: string; kind: string; ref: string; member: string | null; retainUntil: number | null; keep: boolean; createdAt: number }
export declare const ARTIFACT_KINDS: string[];
export declare function recordArtifact(db: Db, artifact: { kind: string; ref: string; member?: string | null; retainUntil?: number | null; keep?: boolean; now?: number }): string;
export declare function artifactsOf(db: Db, member: string): Artifact[];
export declare function expiredArtifacts(db: Db, now?: number): Artifact[];

export declare function pidAlive(pid: number): boolean;
export declare function takeLock(db: Db, name: string, holder: string, options?: { ttlMs?: number; now?: number; alive?: (pid: number) => boolean }): boolean;
export declare function releaseLock(db: Db, name: string, holder: string): boolean;
/** The live holder of `name` at `now`, or null: none, expired, or a process that is gone (its row is removed then). */
export declare function lockHolder(db: Db, name: string, now?: number, alive?: (pid: number) => boolean): string | null;

export declare const LESSON_MAX: number;
export declare const NOTE_MAX: number;
export interface Lesson { id: string; kind: string; text: string; evidence: string; scope: string; state: string; team: string | null;
  sourceMember: string | null; sourceTurn: string | null; approvedBy: string | null; createdAt: number; updatedAt: number;
  proof: Record<string, any> | null; confidence: number | null; triagedBy: string | null; contradicted: Record<string, any>[]; note: string | null }
export declare const LESSON_STATES: string[];
export declare function proposeLesson(db: Db, lesson: { kind: string; text: string; evidence: string; scope: string; team?: string | null;
  sourceMember?: string | null; sourceTurn?: string | null; proof?: unknown; confidence?: number | null; now?: number }): string;
export declare function setLessonState(db: Db, id: string, state: string, options?: { by?: string | null; now?: number }): boolean;
export declare function lessons(db: Db, filter?: { state?: string | string[] | null; team?: string | null; turn?: string | null }): Lesson[];
export declare function getLesson(db: Db, id: string): Lesson | undefined;
export declare function findLesson(db: Db, ref: string | undefined): Lesson | undefined;
export declare function moveLesson(db: Db, id: string, state: string, options?: { from?: string | string[] | null; by?: string | null; note?: string | null;
  contradicted?: unknown; triagedBy?: string | null; now?: number }): boolean;
export declare function recordDecision(db: Db, decision: { team: string; text: string; by: string; source?: string | null; now?: number }): string;
export declare function decisionsOf(db: Db, team: string, limit?: number): { id: string; team: string; text: string; by: string; source: string | null; createdAt: number }[];
export declare function writeNote(db: Db, note: { owner: string; text: string; expiresAt?: number | null; now?: number }): string;
export declare function notesOf(db: Db, owner: string, now?: number): { id: string; owner: string; text: string; createdAt: number; expiresAt: number | null }[];

export interface MemberProcess { member: string; role: string; pid: number | null; startTime: string | null; shellPid: number | null; shellStart: string | null;
  session: string | null; terminal: string | null; tokenHash: string | null }
export declare function recordProcess(db: Db, row: Partial<MemberProcess> & { member: string; role: string; now?: number }): void;
export declare function memberProcesses(db: Db): MemberProcess[];
export declare const APPROVER_FOREVER: number;
export declare function grantApprover(db: Db, grant: { pid: number; startTime: string; comm?: string | null; until: number; now?: number }): number;
/** The grants in force at `now`: not revoked, not ended. `forever`: one lent with `--always`. */
export declare function activeApprovers(db: Db, now?: number): { id: number; pid: number; startTime: string; comm: string | null; grantedAt: number; until: number; forever: boolean }[];
export declare function revokeApprovers(db: Db, options?: { pid?: number | null; now?: number }): number;

export interface TeamMember { member: string; role: "lead" | "peer" | "supervisor"; team: string; owner: string | null; name: string | null; scope: string[]; contracts: string[];
  paused: boolean; unlabeled: number; createdAt: number; state: string; repo: string | null; branch: string | null; task: string | null; retiredAt: number | null;
  /** The member's session generation: 0 at launch, one more per session handoff (04 §5). */
  generation: number;
  successor: string | null; stateAt: number | null;
  /** A Supervisor's Lead quota (step 5), and the owner's goal it was started with; null for others. */
  quota: number | null; goal: string | null }
export declare const MEMBER_STATES: string[];
export declare function setMemberState(db: Db, member: string, state: string, options?: { from?: string | string[] | null; now?: number }): boolean;
export declare const TEAM_ROLES: string[];
export declare function putMember(db: Db, member: { member: string; role: string; team: string; owner?: string | null; name?: string | null; scope?: string[];
  contracts?: string[]; quota?: number | null; goal?: string | null; now?: number }): void;
export declare function getMember(db: Db, member: string): TeamMember | undefined;
export declare function membersOf(db: Db, filter?: { team?: string | null; owner?: string | null; role?: string | null }): TeamMember[];
export declare function memberByName(db: Db, name: string): TeamMember | undefined;
export declare function setMemberGit(db: Db, member: string, git: { repo?: string | null; branch?: string | null; task?: string | null }): boolean;
export declare function retireMember(db: Db, member: string, now?: number): boolean;
export declare function setPaused(db: Db, member: string, paused: boolean): boolean;
export declare function countUnlabeled(db: Db, member: string, unlabeled: boolean): number;
export declare function approvedConfig(db: Db): { body: string; hash: string; approvedBy: string | null; approvedAt: number } | null;
export declare function storeApprovedConfig(db: Db, config: { body: string; hash: string; by?: string | null; now?: number }): void;

export interface Charter { id: string; team: string; charter: Record<string, any>; text: string; hash: string; state: string; by: string | null; note: string | null; createdAt: number; updatedAt: number }
export declare function putCharter(db: Db, charter: { id: string; team: string; charter: unknown; text?: string; hash: string; by?: string | null; now?: number }): string;
export declare function getCharter(db: Db, id: string): Charter | undefined;
export declare function charterOfTeam(db: Db, team: string): Charter | undefined;
export declare function closeCharterIfAbandoned(db: Db, lead: Member, now?: number): string | null;
export declare function charterToEnd(db: Db, lead: Member): Charter | null;
export declare function workstreamAbandoned(db: Db, team: string): boolean;
export declare function endedByOwner(db: Db, member: string): boolean;
export declare function chartersIn(db: Db, states?: string[]): Charter[];
export declare function setCharterState(db: Db, id: string, state: string, options?: { note?: string | null; now?: number }): boolean;

export interface Task { lead: string; task: string; member: string | null; state: string; scope: string[]; contracts: string[]; test: string | null; after: string[]; inputs: string[];
  brief: string | null; start: any; branch: string | null; gate: any; gateFails: number; merged: string | null; note: string | null; createdAt: number; updatedAt: number }
export declare const TASK_STATES: string[];
export declare function putTask(db: Db, task: { lead: string; task: string; member?: string | null; state: string; scope?: string[]; contracts?: string[]; test?: string | null;
  after?: string[]; inputs?: string[]; brief?: string | null; start?: unknown; branch?: string | null; now?: number }): void;
export declare function getTask(db: Db, lead: string, task: string): Task | undefined;
export declare function taskOfMember(db: Db, member: string): Task | undefined;
export declare function tasksOf(db: Db, lead: string): Task[];
export declare function updateTask(db: Db, lead: string, task: string, fields: Partial<Pick<Task, "member" | "state" | "branch" | "gate" | "gateFails" | "merged" | "note">>,
  options?: { from?: string | string[] | null; now?: number }): boolean;
