/*
 * On-demand compression for the packaged app's static files. A file is compressed once per encoding into brotli
 * (quality 9) or gzip (level 9) in libuv's threadpool and the bytes are remembered, keyed by path and encoding,
 * until the file's mtime or size changes or the cache's byte budget evicts the least recently used entry.
 * Nothing here calls a `*Sync` zlib function: the bridge's thread only awaits the threadpool.
 */
import { readFile, stat } from "node:fs/promises";
import { brotliCompress, constants, gzip } from "node:zlib";

export type Encoding = "br" | "gzip";
/** Compresses one file's bytes; injected in tests so they can count calls or hold one open. */
export type Compressor = (data: Buffer, encoding: Encoding) => Promise<Buffer>;

export const MAX_CACHE_BYTES = 64 * 1024 * 1024;
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MIN_COMPRESSIBLE_BYTES = 1024;

/** The default compressor: brotli quality 9 and gzip level 9, both through zlib's async threadpool entry points. */
export const zlibCompressor: Compressor = (data, encoding) => new Promise((resolve, reject) => {
  const done = (error: Error | null, result: Buffer): void => {
    if (error) reject(error);
    else resolve(result);
  };
  if (encoding === "br") brotliCompress(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }, done);
  else gzip(data, { level: 9 }, done);
});

/** Content types worth compressing: text, JavaScript, JSON, the web manifest and SVG. */
export function isCompressibleType(contentType: string | undefined): boolean {
  if (contentType === undefined) return false;
  const type = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  if (type.startsWith("text/")) return true;
  return COMPRESSIBLE_TYPES.has(type);
}
const COMPRESSIBLE_TYPES: ReadonlySet<string> = new Set([
  "application/javascript",
  "application/x-javascript",
  "application/json",
  "application/manifest+json",
  "image/svg+xml",
]);

/**
 * Pick br or gzip from an `Accept-Encoding` list: br when listed with a q other than 0, else gzip the same way,
 * else null (the file as it is). Items are comma-separated with optional `;q=` parameters; no substring matching.
 */
export function chooseEncoding(header: string | readonly string[] | undefined): Encoding | null {
  if (header === undefined) return null;
  const value = typeof header === "string" ? header : header.join(",");
  const accepted = new Map<string, number>();
  for (const item of value.split(",")) {
    const [namePart, ...params] = item.split(";");
    const name = namePart?.trim().toLowerCase();
    if (!name) continue;
    let q = 1;
    for (const param of params) {
      const [key, raw] = param.split("=", 2);
      if (key?.trim().toLowerCase() === "q") {
        const parsed = Number(raw?.trim());
        q = Number.isFinite(parsed) ? parsed : 0;
      }
    }
    accepted.set(name, q);
  }
  if ((accepted.get("br") ?? 0) > 0) return "br";
  if ((accepted.get("gzip") ?? 0) > 0) return "gzip";
  return null;
}

export interface Compressed {
  encoding: Encoding;
  body: Buffer;
}

export interface CompressCacheOptions {
  /** Byte budget for remembered compressed buffers; default 64 MB. */
  maxBytes?: number;
  /** Files larger than this are not compressed (the caller streams them); default 8 MB. */
  maxFileBytes?: number;
  /** Defaults to zlib's async brotli/gzip at quality/level 9. */
  compress?: Compressor;
}

interface Entry {
  mtimeMs: number;
  size: number;
  body: Buffer;
}

interface Inflight {
  mtimeMs: number;
  size: number;
  promise: Promise<Compressed | null>;
}

export class CompressCache {
  readonly #maxBytes: number;
  readonly #maxFileBytes: number;
  readonly #compress: Compressor;
  readonly #entries = new Map<string, Entry>();
  readonly #inflight = new Map<string, Inflight>();
  #bytes = 0;

  constructor({
    maxBytes = MAX_CACHE_BYTES,
    maxFileBytes = MAX_FILE_BYTES,
    compress = zlibCompressor,
  }: CompressCacheOptions = {}) {
    this.#maxBytes = maxBytes;
    this.#maxFileBytes = maxFileBytes;
    this.#compress = compress;
  }

  /** Bytes currently held by remembered compressed buffers. */
  get totalBytes(): number {
    return this.#bytes;
  }

  /** The compressed file, or null when it is over the streaming limit (the caller sends the file as it is). */
  async compressFile(filePath: string, encoding: Encoding): Promise<Compressed | null> {
    const info = await stat(filePath);
    if (!info.isFile() || info.size > this.#maxFileBytes) return null;
    const key = `${filePath}\0${encoding}`;
    const cached = this.#entries.get(key);
    if (cached !== undefined && cached.mtimeMs === info.mtimeMs && cached.size === info.size) {
      // Re-insert so the Map's order is the LRU order.
      this.#entries.delete(key);
      this.#entries.set(key, cached);
      return { encoding, body: cached.body };
    }
    const pending = this.#inflight.get(key);
    if (pending !== undefined && pending.mtimeMs === info.mtimeMs && pending.size === info.size) {
      return pending.promise;
    }
    const promise = (async (): Promise<Compressed> => {
      const raw = await readFile(filePath);
      const body = await this.#compress(raw, encoding);
      this.#remember(key, info.mtimeMs, info.size, body);
      return { encoding, body };
    })();
    this.#inflight.set(key, { mtimeMs: info.mtimeMs, size: info.size, promise });
    try {
      return await promise;
    } finally {
      if (this.#inflight.get(key)?.promise === promise) this.#inflight.delete(key);
    }
  }

  #remember(key: string, mtimeMs: number, size: number, body: Buffer): void {
    const previous = this.#entries.get(key);
    if (previous !== undefined) {
      this.#bytes -= previous.body.length;
      this.#entries.delete(key);
    }
    // A single answer larger than the whole budget is returned to its caller but not remembered.
    if (body.length > this.#maxBytes) return;
    this.#entries.set(key, { mtimeMs, size, body });
    this.#bytes += body.length;
    while (this.#bytes > this.#maxBytes) {
      const oldest = this.#entries.keys().next();
      if (oldest.done) break;
      const evicted = this.#entries.get(oldest.value);
      if (evicted !== undefined) this.#bytes -= evicted.body.length;
      this.#entries.delete(oldest.value);
    }
  }
}
