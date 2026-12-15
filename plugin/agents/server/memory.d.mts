import type { DatabaseSync } from "node:sqlite";
import type { Lesson, TeamMember } from "./tables.mjs";
import type { Actor } from "./team.mjs";

type Db = DatabaseSync;
export interface ScanFinding { kind: "hidden_unicode" | "secret" | "injection"; count?: number; length?: number; phrase?: string }
export declare function filtered(n: number): string;
export declare function scan(text: unknown): { ok: boolean; text: string; findings: ScanFinding[]; reason?: string };
export declare function clean(text: unknown, what?: string): string;
export declare function storeRows(db: Db, store: string): any;
export declare function sealStore(db: Db, store: string, now?: number): string;
export declare function readStore(db: Db, store: string, now?: number): { rows: any; source: "sealed" | "valid" | "kept" };
export declare function teamDecision(db: Db, decision: { team: string; text: string; by: string; source?: string | null; now?: number }): string;
export declare function addNote(db: Db, note: { lead: string; text: string; max?: number; now?: number }): { id: string; used: number; max: number };
export declare function dropNote(db: Db, note: { lead: string; ref: string; now?: number }): string;
export declare const FINDINGS_MAX: number;
export declare function scratchDir(state: string, member: string, options?: { create?: boolean }): string;
export declare function findingsOf(state: string, member: string): { path: string; bytes: number; truncated: boolean; text: string | null; refused: string | null; findings: ScanFinding[] } | null;
export type EvidenceProof =
  | { kind: "file"; ref: string; path: string; from: number; to: number; blob: string; hash: string }
  | { kind: "commit"; ref: string; commit: string }
  | { kind: "turn"; ref: string; turn: string };
export declare function resolveEvidence(db: Db, at: { repo: string | null; commit?: string | null; ref: string }): Promise<EvidenceProof>;
export declare function verifyEvidence(db: Db, at: { repo: string | null; base: string | null; proof: EvidenceProof | null }): Promise<{ ok: boolean; why?: string; moved?: false | { from: number; to: number } }>;
export declare const LESSONS_PER_TURN: number;
export declare function proposeTurnLesson(db: Db, lesson: { member: TeamMember; kind: string; text: string; evidence?: string; scope?: string; confidence?: number | null;
  repo?: string | null; commit?: string | null; now?: number }): Promise<{ id: string; turn: string; proof: EvidenceProof }>;
export declare function triager(db: Db, lesson: Lesson): string | null;
export declare function triageLesson(db: Db, triage: { lesson: Lesson; decision: "keep" | "propose" | "drop" | string; by: string; now?: number }): string;
export declare function lessonHash(lesson: Lesson): string;
export declare function promoteLesson(db: Db, approval: { lesson: Lesson; pinned: string | undefined; by?: string; now?: number }): string;
export declare function dropLessonsOf(db: Db, member: string, now?: number): string[];
export declare const CONTRADICTS_PER_DAY: number;
export declare function contradictLesson(db: Db, contradiction: { lesson: Lesson; by: string; evidence?: string; repo?: string | null; commit?: string | null; now?: number }): Promise<{ to: string; proof: EvidenceProof }>;
export declare function mayRead(actor: Actor, what?: { team?: string | null; noteOwner?: string | null }): boolean;
export declare function search(db: Db, actor: Actor, query: string, options?: { limit?: number }): { kind: string; id: string; team?: string | null; owner?: string; state?: string; at: number; text: string }[];
export declare const BUDGET: { lead: number; peer: number };
export declare const SECTION_CAP: Record<string, number>;
export declare const P1_MAX_ITEMS: number;
export declare const DECISIONS_LOADED: number;
export declare function tokens(text: unknown): number;
export declare function labelled(label: string[], text: string): string;
export interface PackSection { name: string; tokens: number; items: number; dropped: number }
export interface Pack { text: string; hash: string; tokens: number; chars: number; budget: number; sections: PackSection[]; quarantined: { id: string; why: string }[] }
export declare function buildPack(db: Db, spec: { member: TeamMember; roleCard?: string | null; task?: string | null; base?: string | null; repo?: string | null;
  scratch?: string | null; handoff?: { label: string[]; text: string }[] | null; now?: number }): Promise<Pack>;
export declare function savePack(db: Db, state: string, member: string, pack: Pack, options?: { base?: string | null; now?: number }): string;
export declare function handoffItems(db: Db, lead: string, now?: number): { label: string[]; text: string }[];
export declare function packOf(db: Db, member: string): { hash: string; path: string; chars: number; tokens: number; base: string | null; sections: PackSection[]; quarantined: { id: string; why: string }[]; createdAt: number } | null;
export declare function attachToResult(db: Db, state: string | null, routed: { msgId: string; member: TeamMember; turn: { id: string } }): Record<string, any> | null;
