// Uploads in progress (gate-data-plane #03 — a photo that does not fit one 256 KiB frame).
//
// The PWA used to send a whole photo as one `attachment.upload` frame; the gate caps a frame at 256 KiB
// and the host allows 4 MiB, so every photo over ~190 KiB was lost (docs/specs/2026-12-20-gate-data-plane,
// 01-measurements.md §2). Now a photo arrives as
//
//   attachment.begin  { id, name, size }            → attachment.begun { id, blockSize }
//   attachment.chunk  { id, seq, dataBase64 }       → attachment.progress { id, received } every 8th
//   attachment.commit { id }                        → attachment.uploaded { id, path, hint }
//   attachment.abort  { id }                        → (nothing)
//
// 64 KiB raw per chunk, written straight to a spool file under base/attachments/incoming/<device>/<id>.part
// (0700 levels, 0600 file) — the host's heap never holds a photo. commit sniffs the head and copies the
// spool into place through storeAttachment, 64 KiB at a time; the client's name and id never reach the
// stored path. Bounded: 2 sessions per device, 16 in all, 4 MiB each, 2 minutes without a chunk.
//
// Pure exports, no sockets: the device ops in index.mjs call these.

import {
  closeSync, constants, lstatSync, openSync, readSync, readdirSync, unlinkSync, writeSync,
} from 'node:fs';
import { join } from 'node:path';
import { ATTACHMENTS_DIR, MAX_ATTACHMENT_BYTES, ensureLevels, sniffType, storeAttachment } from './attachments.mjs';

export const UPLOAD_BLOCK_BYTES = 64 * 1024;
export const UPLOAD_SESSIONS_PER_DEVICE = 2;
export const UPLOAD_SESSIONS_TOTAL = 16;
export const UPLOAD_TTL_MS = 120_000;
export const UPLOAD_PROGRESS_EVERY = 8;
const INCOMING = 'incoming';
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const COPY_BLOCK = 64 * 1024;

/** Write the whole buffer, whatever a partial write does. */
const writeAll = (fd, bytes) => {
  let off = 0;
  while (off < bytes.length) off += writeSync(fd, bytes, off, bytes.length - off);
};

export function createUploads({ base, now = Date.now, ttlMs = UPLOAD_TTL_MS, perDevice = UPLOAD_SESSIONS_PER_DEVICE, total = UPLOAD_SESSIONS_TOTAL } = {}) {
  const sessions = new Map(); // `${device}:${id}` → session
  const key = (device, id) => `${device}:${id}`;

  /** Close and remove a session and its spool; the stored file, if commit made one, stays. */
  const drop = (s) => {
    sessions.delete(key(s.device, s.id));
    if (s.fd !== null) {
      try { closeSync(s.fd); } catch { /* already closed */ }
      s.fd = null;
    }
    try { unlinkSync(s.path); } catch { /* commit already removed it, or it never existed */ }
  };

  /** End every session that has seen no chunk for the TTL. */
  const sweep = () => {
    const t = now();
    for (const s of [...sessions.values()]) if (t - s.at > ttlMs) drop(s);
  };

  /** Remove spool files a previous process left behind (older than the TTL); never follows a symlink. */
  const cleanLeftovers = () => {
    const root = join(base, ATTACHMENTS_DIR, INCOMING);
    let devices = [];
    try { devices = readdirSync(root, { withFileTypes: true }); } catch { return; }
    for (const d of devices) {
      if (!d.isDirectory()) continue;
      let names = [];
      try { names = readdirSync(join(root, d.name)); } catch { continue; }
      for (const name of names) {
        if (!name.endsWith('.part')) continue;
        const path = join(root, d.name, name);
        try {
          const st = lstatSync(path);
          if (st.isFile() && now() - st.mtimeMs > ttlMs) unlinkSync(path);
        } catch { /* vanished */ }
      }
    }
  };

  /**
   * Open a session. Throws bad_device | bad_id | bad_name | empty | too_large | too_many | in_progress.
   */
  const begin = (device, { id, name, size }) => {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(device)) throw new Error('bad_device');
    if (typeof id !== 'string' || !ID.test(id)) throw new Error('bad_id');
    if (typeof name !== 'string' || name.length < 1 || name.length > 255) throw new Error('bad_name');
    if (!Number.isInteger(size) || size < 1) throw new Error('empty');
    if (size > MAX_ATTACHMENT_BYTES) throw new Error('too_large');
    sweep();
    if (sessions.has(key(device, id))) throw new Error('in_progress');
    let mine = 0;
    for (const s of sessions.values()) if (s.device === device) mine++;
    if (mine >= perDevice || sessions.size >= total) throw new Error('too_many');
    const dir = ensureLevels(base, [ATTACHMENTS_DIR, INCOMING, device]);
    const path = join(dir, `${id}.part`);
    let fd;
    try {
      fd = openSync(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o600);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      // No session owns that id (checked above): a spool a restart left behind. Take the name back.
      unlinkSync(path);
      fd = openSync(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o600);
    }
    const s = { device, id, name, size, path, fd, received: 0, nextSeq: 0, at: now(), sinceProgress: 0 };
    sessions.set(key(device, id), s);
    return s;
  };

  /** Append chunk `seq` (0-based, in order). Returns true when the device is owed a progress reply. */
  const append = (s, seq, bytes) => {
    if (!Number.isInteger(seq) || seq !== s.nextSeq) throw new Error('bad_seq');
    if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new Error('bad_bytes');
    if (s.received + bytes.length > s.size) throw new Error('too_large');
    writeAll(s.fd, bytes);
    s.received += bytes.length;
    s.nextSeq += 1;
    s.at = now();
    s.sinceProgress += 1;
    if (s.sinceProgress < UPLOAD_PROGRESS_EVERY) return false;
    s.sinceProgress = 0;
    return true;
  };

  /** Copy the spool into the month directory as <uuid>.<sniffed ext>; ends the session. */
  const commit = (s) => {
    if (s.received !== s.size) throw new Error('incomplete');
    closeSync(s.fd);
    s.fd = null;
    const src = openSync(s.path, constants.O_RDONLY);
    try {
      const head = Buffer.alloc(16);
      const n = readSync(src, head, 0, 16, 0);
      const type = sniffType(head.subarray(0, n));
      if (!type) throw new Error('bad_type');
      const copy = (out) => {
        const block = Buffer.alloc(COPY_BLOCK);
        let off = 0;
        for (;;) {
          const got = readSync(src, block, 0, COPY_BLOCK, off);
          if (got <= 0) break;
          writeAll(out, block.subarray(0, got));
          off += got;
        }
        if (off !== s.size) throw new Error('incomplete');
      };
      return storeAttachment(base, { name: s.name, type, size: s.size, write: copy });
    } finally {
      closeSync(src);
      drop(s);
    }
  };

  const get = (device, id) => (typeof id === 'string' ? sessions.get(key(device, id)) : undefined);

  return { begin, append, commit, abort: drop, get, sweep, cleanLeftovers, get size() { return sessions.size; } };
}
