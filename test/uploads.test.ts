/**
 * gate-data-plane #03 — a photo crosses the gate in blocks.
 *
 * The PWA sends attachment.begin → attachment.chunk* → attachment.commit, 64 KiB raw per chunk
 * (plugin/server/uploads.mjs). Measured before (01-measurements.md §2): a 300 KiB photo in one frame was
 * closed 1009 at the gate and never uploaded. Here: the session manager's bounds, and the real publisher
 * child taking a 300 KiB photo through a real gate, block by block.
 *
 *   node --test test/uploads.test.ts
 */

import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { startCloud } from '../src/cloud/gateway.ts';
import { State } from '../src/cloud/stores.ts';
import { DeviceSock, type Recv } from './util2.ts';
import { ATTACHMENTS_DIR, listAttachments } from '../plugin/server/attachments.mjs';
import { ATTACHMENT_QUOTA, createAttachmentQuota, createUploads, UPLOAD_BLOCK_BYTES, UPLOAD_TTL_MS } from '../plugin/server/uploads.mjs';

const root = join(import.meta.dirname, '..');
const posix = process.platform !== 'win32';
const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
/** A "photo": the PNG signature then `size` bytes of a pattern the tests can compare back. */
const photo = (size: number) => Buffer.concat([PNG_HEAD, Buffer.alloc(size - PNG_HEAD.length, 0x89)]);

async function waitFor<T>(label: string, check: () => T | Promise<T>): Promise<NonNullable<T>> {
  const deadline = performance.now() + 10_000;
  for (;;) {
    const result = await check();
    if (result) return result;
    if (performance.now() > deadline) throw new Error(`timed out: ${label}`);
    await delay(50);
  }
}

async function stop(child: ChildProcess | undefined) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise<void>((res) => child.once('exit', () => res()));
  child.kill();
  const timer = setTimeout(() => child.kill('SIGKILL'), 1500).unref();
  try { await exited; } finally { clearTimeout(timer); }
}

const incoming = (base: string) => join(base, ATTACHMENTS_DIR, 'incoming');

// ── the session manager ──

test('uploads: begin / chunk / commit stores a 300 KiB photo block by block, spool gone, bytes intact', () => {
  const base = mkdtempSync(join(tmpdir(), 'hg-uploads-'));
  try {
    const u = createUploads({ base });
    const bytes = photo(300 * 1024);
    const s = u.begin('d_phone', { id: 'u_1', name: 'photo.jpg', size: bytes.length });
    assert.equal(u.size, 1);
    const blocks = Math.ceil(bytes.length / UPLOAD_BLOCK_BYTES);
    let progress = 0;
    for (let seq = 0; seq < blocks; seq++) {
      if (u.append(s, seq, bytes.subarray(seq * UPLOAD_BLOCK_BYTES, (seq + 1) * UPLOAD_BLOCK_BYTES))) progress++;
    }
    assert.equal(progress, Math.floor(blocks / 8), 'a progress reply is owed every 8th block (none for 5)');
    assert.ok(existsSync(join(incoming(base), 'd_phone', 'u_1.part')), 'the spool exists while the upload runs');
    const saved = u.commit(s);
    assert.match(saved.path, /[0-9a-f-]{36}\.png$/, 'stored as <uuid>.png — the ext comes from the magic bytes, not the name');
    assert.ok(readFileSync(saved.path).equals(bytes), 'every byte arrived intact');
    assert.equal(statSync(saved.path).size, bytes.length);
    assert.equal(u.size, 0, 'the session ended');
    assert.ok(!existsSync(join(incoming(base), 'd_phone', 'u_1.part')), 'the spool is gone');
    assert.equal(listAttachments(base).length, 1);
    if (posix) assert.equal(statSync(saved.path).mode & 0o777, 0o600, 'file 0600');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('uploads: bounds — 2 per device, 16 in all, 4 MiB each, ids checked, the same id once', () => {
  const base = mkdtempSync(join(tmpdir(), 'hg-uploads-'));
  try {
    const u = createUploads({ base });
    u.begin('d_a', { id: 'a1', name: 'x.png', size: 100 });
    u.begin('d_a', { id: 'a2', name: 'x.png', size: 100 });
    assert.throws(() => u.begin('d_a', { id: 'a3', name: 'x.png', size: 100 }), /too_many/, 'a third upload for one device');
    assert.throws(() => u.begin('d_a', { id: 'a1', name: 'x.png', size: 100 }), /in_progress/, 'the same id twice');
    for (let i = 0; i < 14; i++) u.begin(`d_${i}`, { id: 'x', name: 'x.png', size: 100 });
    assert.equal(u.size, 16);
    assert.throws(() => u.begin('d_zzz', { id: 'x', name: 'x.png', size: 100 }), /too_many/, 'the 17th upload in all');
    assert.throws(() => u.begin('d_bad', { id: '../etc', name: 'x.png', size: 100 }), /bad_id/);
    assert.throws(() => u.begin('d_bad', { id: 'ok', name: '', size: 100 }), /bad_name/);
    assert.throws(() => u.begin('d_bad', { id: 'ok', name: 'x.png', size: 0 }), /empty/);
    assert.throws(() => u.begin('d_bad', { id: 'ok', name: 'x.png', size: 4 * 1024 * 1024 + 1 }), /too_large/);
    assert.throws(() => u.begin('../escape', { id: 'ok', name: 'x.png', size: 100 }), /bad_device/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('uploads: an out-of-order chunk, an incomplete commit and a non-image end the session cleanly', () => {
  const base = mkdtempSync(join(tmpdir(), 'hg-uploads-'));
  try {
    const u = createUploads({ base });
    const s = u.begin('d_a', { id: 'o1', name: 'x.png', size: 300 });
    u.append(s, 0, Buffer.alloc(100));
    assert.throws(() => u.append(s, 2, Buffer.alloc(100)), /bad_seq/, 'a skipped chunk');
    assert.throws(() => u.append(s, 0, Buffer.alloc(100)), /bad_seq/, 'a repeated chunk');
    assert.throws(() => u.append(s, 1, Buffer.alloc(400)), /too_large/, 'more than the declared size');
    assert.throws(() => u.commit(s), /incomplete/, 'a commit with chunks missing');
    assert.equal(u.get('d_a', 'o1'), s, 'a refused chunk leaves the session to the caller to abort');
    u.abort(s);
    assert.equal(u.size, 0);
    assert.ok(!existsSync(join(incoming(base), 'd_a', 'o1.part')), 'abort removes the spool');

    const t = u.begin('d_a', { id: 't1', name: 'x.png', size: 64 });
    u.append(t, 0, Buffer.alloc(64, 0x41)); // "AAAA…" — no image magic
    assert.throws(() => u.commit(t), /bad_type/);
    assert.equal(u.size, 0, 'a refused commit ends the session');
    assert.equal(listAttachments(base).length, 0, 'nothing was stored');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('uploads: a session idle for the TTL is swept; spool files a restart left behind are cleaned, symlinks untouched', { skip: !posix && 'symlinks and mode bits' }, () => {
  const base = mkdtempSync(join(tmpdir(), 'hg-uploads-'));
  try {
    let clock = 1_000_000;
    const u = createUploads({ base, now: () => clock });
    const s = u.begin('d_a', { id: 'old', name: 'x.png', size: 100 });
    u.append(s, 0, Buffer.alloc(100));
    clock += UPLOAD_TTL_MS + 1;
    u.sweep();
    assert.equal(u.size, 0, 'the idle session is gone');
    assert.ok(!existsSync(join(incoming(base), 'd_a', 'old.part')), 'and so is its spool');

    // Leftovers from a previous process: an old one goes, a fresh one stays, a symlink is never followed.
    const dev = join(incoming(base), 'd_old');
    mkdirSync(dev, { recursive: true });
    const stale = join(dev, 'stale.part');
    writeFileSync(stale, 'x');
    const fresh = join(dev, 'fresh.part');
    writeFileSync(fresh, 'x');
    const outside = join(base, 'outside.txt');
    writeFileSync(outside, 'keep');
    const link = join(dev, 'link.part');
    symlinkSync(outside, link);
    const old = new Date(Date.now() - UPLOAD_TTL_MS - 60_000);
    utimesSync(stale, old, old);
    createUploads({ base }).cleanLeftovers();
    assert.ok(!existsSync(stale), 'the stale spool is removed');
    assert.ok(existsSync(fresh), 'a fresh spool stays (its upload may still be running)');
    assert.ok(existsSync(link) && existsSync(outside) && readFileSync(outside, 'utf8') === 'keep', 'a symlink is left alone, its target untouched');
    assert.deepEqual(readdirSync(join(base, ATTACHMENTS_DIR)).filter((n) => /^\d{4}-\d{2}$/.test(n)), [], 'listAttachments never sees the incoming dir as a month');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

// ── through the real publisher child and a real gate ──

test('quota (gate-data-plane #08): 20 files and 40 MiB per device per hour, each device its own, the window restarts an hour after its first file', () => {
  let t = 1_000_000;
  const q = createAttachmentQuota({ now: () => t });
  const MiB = 1024 * 1024;
  assert.deepEqual(ATTACHMENT_QUOTA, { files: 20, bytes: 40 * MiB, windowMs: 3_600_000 }, 'the owner\'s proposed numbers, in one place');
  // Files: twenty small ones go, the twenty-first does not.
  for (let i = 0; i < 20; i++) {
    assert.equal(q.allows('a', 10), true, `file ${i + 1}`);
    q.charge('a', 10);
  }
  assert.equal(q.allows('a', 10), false, 'the 21st file');
  assert.deepEqual(q.used('a'), { files: 20, bytes: 200, since: 1_000_000 });
  // Bytes: a 2 MiB file is the 20th by count, but 4 MiB ones trip the bytes first.
  const b = createAttachmentQuota({ now: () => t });
  for (let i = 0; i < 10; i++) {
    assert.equal(b.allows('d', 4 * MiB), true, `4 MiB file ${i + 1}`);
    b.charge('d', 4 * MiB);
  }
  assert.equal(b.allows('d', 1), false, '40 MiB stored: not one byte more');
  assert.equal(b.used('d').files, 10, 'by bytes, not by count');
  assert.equal(b.allows('d', 4 * MiB + 1), false, 'a single file over the whole quota, at an empty window');
  assert.equal(b.allows('e', 4 * MiB), true, 'each device its own');
  // Asking does not charge; a refused file charges nothing.
  const c = createAttachmentQuota({ now: () => t });
  for (let i = 0; i < 100; i++) assert.equal(c.allows('x', 1), true);
  assert.equal(c.used('x').files, 0, 'asking is free');
  // The window: an hour after the device's first file, the count starts over — not before.
  t += ATTACHMENT_QUOTA.windowMs - 1;
  assert.equal(q.allows('a', 10), false, 'still the same window');
  t += 1;
  assert.equal(q.allows('a', 4 * MiB), true, 'a new window: everything is allowed again');
  q.charge('a', 4 * MiB);
  assert.deepEqual(q.used('a'), { files: 1, bytes: 4 * MiB, since: t }, 'and the window starts at this file');
  assert.equal(q.allows('other', 10), true, 'another device is untouched');
});

test('attachment.begin / chunk / commit over the device channel: a 600 KiB photo lands on the agent machine', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-att-blocks-'));
  const log: string[] = [];
  let cloud: Awaited<ReturnType<typeof startCloud>> | undefined;
  let publisher: ChildProcess | undefined;
  try {
    const stub = join(dir, 'herdr-stub.sh');
    writeFileSync(stub, '#!/bin/sh\nexit 0\n');
    chmodSync(stub, 0o755);
    const accounts = [{ id: 'a1', name: 'test', token: 'blocks-owner' }];
    const statePath = join(dir, 'state.json');
    const state = new State(accounts, statePath);
    const { room, token } = state.addRoom('a1', 'blocks-host');
    const { device, secret } = state.addDevice(room, 'blocks-device', 'act') // act: attachments need it (gate-data-plane #08);
    cloud = await startCloud({ accounts, statePath, log: (entry) => log.push(entry) });
    const config = join(dir, 'publisher');
    mkdirSync(config);
    writeFileSync(join(config, 'herdgate.env'), `HERDGATE_URL=http://127.0.0.1:${cloud.port}\nHERDGATE_ROOM_TOKEN=${token}\n`, { mode: 0o600 });
    publisher = spawn(process.execPath, [join(root, 'plugin/server/index.mjs'), 'serve'], {
      cwd: dir,
      env: {
        PATH: process.env.PATH, HOME: dir,
        HERDR_BIN_PATH: stub, HERDR_PLUGIN_ID: 'dev.herdgate.host',
        HERDR_PLUGIN_CONFIG_DIR: config, HERDR_PLUGIN_STATE_DIR: config,
        HERDGATE_PUBLISHER_CHILD: '1', HERDGATE_TUI_ONLY: '1',
      },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    publisher.stderr!.setEncoding('utf8').on('data', (chunk) => log.push(chunk));
    await waitFor('publisher connected', () => log.some((entry) => entry.includes('herdgate: connected to')));

    const sock = new DeviceSock(`ws://127.0.0.1:${cloud.port}/v1/device/ws`);
    const hello = await sock.hello({ device: device.id, deviceSecret: secret });
    assert.equal(hello.t, 'hello', JSON.stringify(hello));
    const replies: Record<string, unknown>[] = [];
    const send = async (payload: Record<string, unknown>) => {
      await sock.send({ t: 'frame', payload });
      // Every reply to an upload carries the upload id (progress, errors) or follows a commit.
    };
    const next = async (pred: (p: Recv & { op?: string }) => boolean, label: string) => {
      const deadline = performance.now() + 10_000;
      for (;;) {
        const frame = await sock.expect('frame');
        const reply = frame.payload as Recv & { op?: string };
        replies.push(reply as Record<string, unknown>);
        if (pred(reply)) return reply;
        if (reply.op === 'error') assert.fail(`an error came before ${label}: ${String(reply.message)}`);
        if (performance.now() > deadline) assert.fail(`no ${label} in time`);
      }
    };
    const isOp = (op: string) => (p: { op?: string; id?: string }, id?: string) => p.op === op && (id === undefined || p.id === id);

    t.diagnostic('a 600 KiB photo in 10 blocks: begun, one progress reply, uploaded with path + hint, bytes intact');
    const bytes = photo(600 * 1024);
    const blocks = Math.ceil(bytes.length / UPLOAD_BLOCK_BYTES);
    assert.equal(blocks, 10);
    const sizes: number[] = [];
    await send({ op: 'attachment.begin', id: 'u_blocks', name: 'photo.png', size: bytes.length });
    const begun = await next(isOp('attachment.begun'), 'attachment.begun');
    assert.equal(begun.id, 'u_blocks');
    assert.equal(begun.blockSize, UPLOAD_BLOCK_BYTES);
    for (let seq = 0; seq < blocks; seq++) {
      const slice = bytes.subarray(seq * UPLOAD_BLOCK_BYTES, (seq + 1) * UPLOAD_BLOCK_BYTES);
      const payload = { op: 'attachment.chunk', id: 'u_blocks', seq, dataBase64: slice.toString('base64') };
      sizes.push(JSON.stringify(payload).length);
      await send(payload);
    }
    assert.ok(Math.max(...sizes) < 100_000, `no chunk frame exceeds 100 KB (largest ${Math.max(...sizes)})`);
    await send({ op: 'attachment.commit', id: 'u_blocks' });
    const uploaded = await next(isOp('attachment.uploaded'), 'attachment.uploaded');
    assert.equal(uploaded.id, 'u_blocks');
    const path = String(uploaded.path);
    assert.match(path, /attachments[/\\]\d{4}-\d{2}[/\\][0-9a-f-]{36}\.png$/);
    assert.equal(uploaded.hint, `Please open and inspect this image: ${path}`);
    assert.ok(readFileSync(path).equals(bytes), 'the file on the agent machine has every byte');
    assert.ok(replies.some((r) => r.op === 'attachment.progress' && r.id === 'u_blocks'), 'a progress reply came during the upload');
    assert.ok(!existsSync(join(config, ATTACHMENTS_DIR, 'incoming', device.id, 'u_blocks.part')), 'no spool left behind');

    t.diagnostic('the old one-frame path still works for a small file');
    const small = photo(12);
    await send({ op: 'attachment.upload', name: 'small.png', dataBase64: small.toString('base64') });
    const one = await next(isOp('attachment.uploaded'), 'attachment.uploaded (one frame)');
    assert.ok(readFileSync(String(one.path)).equals(small));

    t.diagnostic('refusals name the upload and store nothing');
    await send({ op: 'attachment.begin', id: 'u_big', name: 'big.png', size: 4 * 1024 * 1024 + 1 });
    const big = await next(isOp('error'), 'the too-large refusal');
    assert.equal(big.id, 'u_big');
    assert.match(String(big.message), /over 4 MiB/);
    await send({ op: 'attachment.begin', id: 'u_seq', name: 'x.png', size: 200 });
    await next(isOp('attachment.begun'), 'begun u_seq');
    await send({ op: 'attachment.chunk', id: 'u_seq', seq: 0, dataBase64: Buffer.alloc(100).toString('base64') });
    await send({ op: 'attachment.chunk', id: 'u_seq', seq: 7, dataBase64: Buffer.alloc(100).toString('base64') });
    const ooo = await next(isOp('error'), 'the out-of-order refusal');
    assert.equal(ooo.id, 'u_seq');
    assert.match(String(ooo.message), /out of order/);
    await send({ op: 'attachment.commit', id: 'u_seq' });
    const gone = await next(isOp('error'), 'no such upload');
    assert.match(String(gone.message), /no such upload/);
    await send({ op: 'attachment.chunk', id: 'u_oversize', seq: 0, dataBase64: Buffer.alloc(UPLOAD_BLOCK_BYTES + 1).toString('base64') });
    const list = await listAttachments(config);
    assert.equal(list.length, 2, 'exactly the two accepted photos are stored');
    assert.ok(log.some((entry) => entry.includes('u_seq') && entry.includes('bad_seq')), 'the refusal is on the host log');
    sock.close();
  } catch (err) {
    t.diagnostic(log.join('\n').slice(-4000));
    throw err;
  } finally {
    await stop(publisher);
    await cloud?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
