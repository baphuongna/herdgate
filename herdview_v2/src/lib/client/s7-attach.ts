/*
 * Slice S7b, F17: attach a file to the pane's program through herdr-core's `terminal.put`.
 *
 * The method, exactly as hc 0.1.21's schema states it: `terminal.put {terminal, name, data}` where
 * `data` is the file's bytes as base64 ("at most 8 MB raw") and `name` is "kept so `.png` stays `.png`
 * (a suffix when taken)". It answers `PutResult{path, bytes}` — "Where it landed, as the terminal's
 * machine sees it" — and, per its own description, **types nothing**: "paste the path yourself". That
 * last clause is why this slice inserts a path into the draft and never a send.
 *
 * The frame is the real ceiling, not the 8 MB. One `rpc` is one envelope frame and the Gate closes a
 * socket over `MAX_FRAME_BYTES` (256 KiB, `src/protocol/envelope.ts`); base64 spends four bytes per
 * three, so ~180 KiB of a file is what one frame can carry once the envelope and the escaping are paid
 * for. And `terminal.put` has **no append and no offset** (read from the schema: three parameters, one
 * shot), so a single file larger than that cannot be sent in parts — three parts would land as three
 * unrelated files, each a fragment, under a suffixed name. This module therefore splits an attach into
 * *one frame per file* and refuses a file that cannot fit in one, with its size, instead of inventing a
 * reassembly the backend does not have.
 *
 * Everything here is pure: it plans frames, measures them and words the refusal. `session.putTerminal`
 * performs them one at a time, and the panel draws the progress it reports.
 */

import { encode, MAX_FRAME_BYTES } from "../protocol/index.ts";

/** F17: one file may be at most 8 MB, hc's own `terminal.put` ceiling. */
export const ATTACH_MAX_BYTES = 8 * 1024 * 1024;
/** F17: the most raw bytes one frame carries: base64 is 4/3 of this, and 256 KiB is the frame. */
export const PUT_CHUNK_BYTES = 180 * 1024;
/**
 * Bytes reserved in every measured frame for the two cloud wrappers (`device`, `seq`) and the envelope
 * keys — the same reserve `read-options.ts` uses for a read, and the adapter measures the real frame
 * again before any transport sees it (`adapter/core.ts` `frame_too_large`).
 */
export const PUT_FRAME_RESERVE = 512;

/** base64 length of `bytes` raw bytes, without allocating the string. */
export function base64Length(bytes: number): number {
  return 4 * Math.ceil(Math.max(0, bytes) / 3);
}

/**
 * The exact size of the `rpc` frame one put would travel in, measured with the protocol's own encoder
 * on the local-bridge leg (the narrowest of the three; the reserve pays for the others).
 */
export function putFrameBytes(terminal: string, name: string, rawBytes: number): number {
  const payload = {
    hv: 1,
    kind: "rpc",
    backend: "hc",
    id: "r999",
    method: "terminal.put",
    params: { terminal, name, data: "A".repeat(base64Length(rawBytes)) },
  };
  return new TextEncoder().encode(encode({ t: "frame", payload })).byteLength;
}

/**
 * The largest raw file this pane can take in one frame: `PUT_CHUNK_BYTES`, unless the name and the
 * terminal's address cost so many JSON bytes that the reserve no longer covers them — then the measured
 * room left, and zero when not even one byte fits. A caller reports a zero instead of retrying.
 *
 * Measured, not estimated: the base64 body is 4/3 of the raw bytes and the envelope around it is what
 * `putFrameBytes` encodes. With the name capped at 120 characters (`safeAttachName`) this is
 * `PUT_CHUNK_BYTES` in practice; the search exists so a future longer name cannot silently overrun.
 */
export function putCeiling(terminal: string, name: string): number {
  const budget = MAX_FRAME_BYTES - PUT_FRAME_RESERVE;
  if (putFrameBytes(terminal, name, 0) > budget) return 0;
  if (putFrameBytes(terminal, name, PUT_CHUNK_BYTES) <= budget) return PUT_CHUNK_BYTES;
  let low = 0;
  let high = PUT_CHUNK_BYTES;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (putFrameBytes(terminal, name, middle) <= budget) low = middle;
    else high = middle - 1;
  }
  return low;
}

export interface AttachInput {
  /** The file's name as the program will see it (`PutResult.path` keeps it, with a suffix when taken). */
  name: string;
  bytes: number;
  /** Set for an image, so the panel can say what it is attaching. A guess from the extension only. */
  image?: boolean;
}

export interface AttachFrame {
  name: string;
  bytes: number;
  /** base64 payload length this frame will carry, and the frame's measured size. */
  base64Bytes: number;
  frameBytes: number;
}

export type AttachPlan =
  | { ok: true; frames: AttachFrame[]; totalBytes: number }
  | { ok: false; reason: string; offending?: string };

const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".avif", ".svg", ".heic"]);

/** A file the input control offers: its name and size, and whether its extension names an image. */
export function attachInputOf(file: { name: string; size: number; type?: string }): AttachInput {
  const name = file.name.trim() || "attachment";
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot).toLowerCase() : "";
  return { name, bytes: Math.max(0, Math.floor(file.size)), image: IMAGE_EXT.has(ext) || (file.type ?? "").startsWith("image/") };
}

/** A name the backend will accept: no separators, no control characters, never empty. */
export function safeAttachName(name: string): string {
  const base = name.split(/[\\/]+/).filter(Boolean).at(-1) ?? "";
  const clean = base.replace(/[\u0000-\u001f\u007f]+/g, "").trim();
  return (clean || "attachment").slice(0, 120);
}

/**
 * Plan the frames for one attach: one per file, in the order the person picked them. Nothing is sent
 * here; a plan that cannot be carried is refused whole (`ok: false`) so the panel never starts a
 * sequence it will have to abandon halfway for a reason it could have known first.
 */
export function planAttach(terminal: string, inputs: readonly AttachInput[]): AttachPlan {
  if (inputs.length === 0) return { ok: false, reason: "No file was selected." };
  const frames: AttachFrame[] = [];
  let totalBytes = 0;
  for (const input of inputs) {
    const name = safeAttachName(input.name);
    if (input.bytes <= 0) return { ok: false, reason: `${name} is empty (0 bytes); there is nothing to put beside the terminal.`, offending: input.name };
    if (input.bytes > ATTACH_MAX_BYTES) {
      return {
        ok: false,
        reason: `${name} is ${formatSize(input.bytes)}; herdr-core's terminal.put takes at most ${formatSize(ATTACH_MAX_BYTES)}.`,
        offending: input.name,
      };
    }
    const ceiling = putCeiling(terminal, name);
    if (ceiling === 0) {
      return { ok: false, reason: `This pane's address leaves no room for a terminal.put frame with a name this long (${name}).`, offending: input.name };
    }
    if (input.bytes > ceiling) {
      return {
        ok: false,
        reason: `${name} is ${formatSize(input.bytes)} but one frame carries ${formatSize(ceiling)}: herdr-core's terminal.put takes a whole file and has no append, so one file cannot be sent in parts. Attach a smaller file.`,
        offending: input.name,
      };
    }
    const base64Bytes = base64Length(input.bytes);
    const frameBytes = putFrameBytes(terminal, name, input.bytes);
    if (frameBytes > MAX_FRAME_BYTES - PUT_FRAME_RESERVE) {
      return { ok: false, reason: `${name} would need a ${frameBytes}-byte frame, over the ${MAX_FRAME_BYTES}-byte limit.`, offending: input.name };
    }
    frames.push({ name, bytes: input.bytes, base64Bytes, frameBytes });
    totalBytes += input.bytes;
  }
  return { ok: true, frames, totalBytes };
}

/** The bytes one plan will actually send, which the panel shows before the first frame goes out. */
export function planSummary(plan: Extract<AttachPlan, { ok: true }>): string {
  const count = plan.frames.length;
  return `${count} file${count === 1 ? "" : "s"}, ${formatSize(plan.totalBytes)} in ${count} terminal.put frame${count === 1 ? "" : "s"}${count === 1 ? "" : " (one per file)"}`;
}

/** A byte count the panel can print. */
export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "unknown size";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MiB`;
}

// ---- progress ----

export interface AttachProgress {
  /** How many frames of the plan have been answered, and how many there are. */
  sent: number;
  total: number;
  /** Raw bytes already put beside the terminal, and the plan's own total. */
  bytes: number;
  totalBytes: number;
  /** Where each answered frame landed, as the terminal's machine sees it (`PutResult.path`). */
  paths: string[];
}

export function initialProgress(plan: Extract<AttachPlan, { ok: true }>): AttachProgress {
  return { sent: 0, total: plan.frames.length, bytes: 0, totalBytes: plan.totalBytes, paths: [] };
}

/**
 * A partial attach says what landed, because the person has to decide what to do with it: the paths are
 * the backend's own answers, so "sent 2 of 3" is not a claim about the third.
 */
export function progressText(progress: AttachProgress, failure?: string): string {
  const done = `${progress.sent} of ${progress.total} frame${progress.total === 1 ? "" : "s"} sent (${formatSize(progress.bytes)} of ${formatSize(progress.totalBytes)})`;
  if (!failure) return progress.sent === progress.total ? `${done} — the path is in the draft, not sent` : `${done}…`;
  const landed = progress.paths.length > 0 ? ` Landed: ${progress.paths.join(", ")}.` : " Nothing landed.";
  return `${done} before it stopped: ${failure.replace(/\.$/, "")}.${landed}`;
}

/** The draft text an attach contributes: one path per line, backtick-quoted so a space in a name is unambiguous. */
export function attachInsertion(paths: readonly string[]): string {
  return paths.map((path) => `\`${path}\``).join("\n");
}

/**
 * F17's note. The method types nothing, so a person must paste the path (or let the dock insert it and
 * press Send themselves); nothing here can make a program read a file the path points at.
 */
export const ATTACH_NOTE = "terminal.put ghi file cạnh terminal và trả về đường dẫn — nó không gõ gì (\"Types nothing: paste the path yourself\"). Herdview chèn đường dẫn vào draft, không tự gửi.";
export const ATTACH_NOTE_EN = "terminal.put writes the file beside the terminal and answers its path; it types nothing, so the dock inserts the path and you still press Send.";

/** Why attaching is not offered at all: the method is herdr-core's (Herdr 0.9.5 has no `terminal.put`). */
export function attachAvailability(input: {
  backend: "hc" | "tui";
  online: boolean;
  scope: "read" | "act" | null;
  canAct: boolean;
}): { ok: true } | { ok: false; reason: string } {
  if (input.backend !== "hc") return { ok: false, reason: "Attaching is herdr-core's terminal.put; a Herdr TUI pane has no such method." };
  if (!input.online) return { ok: false, reason: "herdr-core is not connected." };
  if (input.scope !== "act") return { ok: false, reason: "This connection is read only, so nothing can be put beside the pane." };
  if (!input.canAct) return { ok: false, reason: "Unavailable until the herdr-core inventory is current." };
  return { ok: true };
}
