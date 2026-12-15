import type { DatabaseSync } from "node:sqlite";
import type { Message, TeamMember, Turn } from "./tables.mjs";
import type { Actor } from "./team.mjs";
import type { TeamsConfig } from "./teams-config.mjs";

type Db = DatabaseSync;
type Config = Partial<TeamsConfig> & { guard?: Partial<TeamsConfig["guard"]> } | undefined;
export interface Delivery { kind: "question" | "batch"; messages: Message[] }
export declare const MAX_BODY: number;
export declare const RANK: Record<string, number>;
export declare const BATCH_MAX: number;
export declare function immediate<T>(db: Db, fn: () => T): T;
export declare function priorityOf(message: { from: string; kind: string; label?: string | null }): number;
export declare function exempt(message: { from: string; kind: string }): boolean;
export declare function neutralise(text: unknown): string;
export declare function causality(db: Db, from: Actor, toId: string, options?: { causeMsgs?: string[] | null; causeTurn?: string | null }): { chain: string | null; hop: number; chainOwner: string; causeTurn: string | null };
export declare function wouldDeadlock(db: Db, fromId: string, toId: string, now?: number): boolean;
export declare function send(db: Db, message: { from: Actor; to: TeamMember | "owner"; kind: string; body: string; label?: string | null; answerTo?: string | null;
  blockingMs?: number; causeMsgs?: string[] | null; causeTurn?: string | null; meta?: Record<string, unknown>; config?: Config; now?: number }): Message;
export declare function alert(db: Db, alert: { to: string | null; about: string; epoch: string | number; body: string; now?: number }): string | null;
export declare function effectiveRank(message: Pick<Message, "priority" | "createdAt">, now: number, guard: TeamsConfig["guard"]): number;
export declare function queueOf(db: Db, member: string, options?: { now?: number; config?: Config }): (Message & { rank: number })[];
export declare function nextDelivery(db: Db, member: string, options?: { now?: number; config?: Config }): Delivery | null;
export declare function wakesNow(message: Pick<Message, "from" | "kind" | "meta">): boolean;
export declare function supervisorWakeDue(db: Db, member: string, queue: Message[], options?: { now?: number; config?: Config }): boolean;
export declare function claim(db: Db, msgIds: string[], options?: { now?: number; config?: Config }): string[];
export declare function prove(db: Db, msgId: string, now?: number): boolean;
export declare function envelope(db: Db, message: Message): string;
export declare function deliveryText(db: Db, delivery: Delivery, options?: { header?: string | null }): string;
export declare function sweepTimers(db: Db, options?: { now?: number; config?: Config }): { unproven: string[]; expired: string[] };
export declare function markUnproven(db: Db, message: Message, options: { now?: number; why: string }): boolean;
export declare function unproveAfterInterrupt(db: Db, member: string, now?: number): string[];
export declare function answerQuestion(db: Db, answer: { question: Message; from: Actor; body: string; causeTurn?: string | null; config?: Config; now?: number }): Message | null;
export declare function routeTurn(db: Db, route: { turn: Turn | undefined; reply?: string; reportPath?: string | null; config?: Config; now?: number }): Message | null;
export declare function waitAnswer(db: Db, msgId: string, options: { waitMs: number; pollMs?: number; tick?: () => Promise<void>; clock?: () => number; sleep?: (ms: number) => Promise<void> }):
  Promise<{ answered: true; answer: Message } | { answered: false; pending: string; question: Message }>;
export declare function messagesOf(db: Db, member: string, options?: { all?: boolean; limit?: number }): Message[];
