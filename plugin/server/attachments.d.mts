// Device attachments: a photo or a file a request carries, stored under the month it arrived in, by a name the host picks.
export declare const MAX_ATTACHMENT_BYTES: 4194304;
export declare const ATTACHMENTS_DIR: "attachments";
/** The image type the bytes announce (png, jpg, gif, webp); null for anything else. */
export declare function sniffType(bytes: unknown): "png" | "jpg" | "gif" | "webp" | null;
/** Writes the bytes under a uuid name; answers the id and the path. */
export declare function saveAttachment(base: string, attachment: { name: string; bytes: Buffer }): { id: string; path: string };
export interface Attachment { id: string; path: string; size: number; at: number }
/** Every stored attachment, newest first. Never throws: a month that cannot be read is skipped. */
export declare function listAttachments(base: string): Attachment[];
export interface GcReport {
  attachments: number;
  candidates: { id: string; path: string; size: number; at: number }[];
  bytesReclaimable: number;
  errors: unknown[];
  applied: boolean;
  deleted: number;
  bytesFreed: number;
}
/** The attachments older than `days`, counted; deleted only when `apply` is set. */
export declare function gcAttachments(base: string, options?: { days?: number; apply?: boolean; now?: number }): GcReport;
