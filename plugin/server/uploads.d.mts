// Uploads in progress: a photo too big for one 256 KiB frame arrives in blocks (attachment.begin / chunk / commit).
export declare const UPLOAD_BLOCK_BYTES: 65536;
export declare const UPLOAD_SESSIONS_PER_DEVICE: 2;
export declare const UPLOAD_SESSIONS_TOTAL: 16;
export declare const UPLOAD_TTL_MS: 120000;
export declare const UPLOAD_PROGRESS_EVERY: 8;
export interface UploadSession {
  device: string;
  id: string;
  name: string;
  size: number;
  path: string;
  received: number;
  nextSeq: number;
}
export interface Uploads {
  /** Opens a session; throws bad_device | bad_id | bad_name | empty | too_large | too_many | in_progress. */
  begin(device: string, upload: { id: string; name: string; size: number }): UploadSession;
  /** Appends chunk `seq` (0-based, in order); true when the device is owed a progress reply. Throws bad_seq | bad_bytes | too_large. */
  append(session: UploadSession, seq: number, bytes: Buffer): boolean;
  /** Copies the spool into place as <uuid>.<sniffed ext> and ends the session; throws incomplete | bad_type | too_large | symlink. */
  commit(session: UploadSession): { id: string; path: string };
  abort(session: UploadSession): void;
  get(device: string, id: string): UploadSession | undefined;
  /** Ends every session that has seen no chunk for the TTL. */
  sweep(): void;
  /** Removes spool files a previous process left behind, older than the TTL; never follows a symlink. */
  cleanLeftovers(): void;
  readonly size: number;
}
export declare function createUploads(options?: { base: string; now?: () => number; ttlMs?: number; perDevice?: number; total?: number }): Uploads;
/** What one device may store per hour (gate-data-plane #08). */
export const ATTACHMENT_QUOTA: Readonly<{ files: number; bytes: number; windowMs: number }>;
export interface AttachmentQuota {
  /** Whether a file of `size` bytes may be stored now. */
  allows(device: string, size: number): boolean;
  /** Count a file that was stored. */
  charge(device: string, size: number): void;
  used(device: string): { files: number; bytes: number; since: number };
}
export function createAttachmentQuota(o?: { now?: () => number; files?: number; bytes?: number; windowMs?: number }): AttachmentQuota;
