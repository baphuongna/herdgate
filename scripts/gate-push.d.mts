// Types for scripts/gate-push.mjs (off-site encrypted backup push).
import type { SpawnSyncReturns } from "node:child_process";
/** A test's stand-in for the child processes a push runs (ssh, tar, …); `null` hands them back to the real runner. */
export function setRunnerForTests(
  fn: ((call: { cmd: string; args: string[]; opts?: { input?: string | Buffer } & Record<string, unknown> }) => SpawnSyncReturns<Buffer> | { status: number | null; stdout?: Buffer | string; stderr?: Buffer | string }) | null,
): void;
export function loadKey(keyFile: string): Buffer;
export function encryptBlob(key: Buffer, plain: Buffer): Buffer;
export function decryptBlob(key: Buffer, blob: Buffer): Buffer;
export function remoteName(backupDir: string): string;
export function pruneKeep(names: string[], keep: number): string[];
export function latestBackup(root?: string): string | null;
export function pushLatest(o: {
  host: string;
  port?: number;
  path: string;
  keep?: number;
  key?: string;
  backup?: string;
  root?: string;
}): { code: number; message: string };
export function decryptArchive(o: { inFile: string; outDir: string; key?: string }): { code: number; message: string };
