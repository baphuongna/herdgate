/*
 * Bộ nhớ của Files (đợt 7 + nâng cấp đa tab VS Code) — nằm ngoài React và ngoài phần tải lười.
 *
 * - `filesMemory`: giữ API cũ tương thích test/host-pane-tools.test.ts.
 * - `fileBuffers`: bộ nhớ đa buffer theo từng `(host, workspaceId, root, file)` — chuyển tab giữa
 *   nhiều file đang sửa dở hay quay về Terminal KHÔNG mất nháp; đổi tên file vẫn giữ nguyên nháp.
 * - `treeMemory`: nhớ các thư mục đang mở, thư mục chọn và `version` làm mới của cây bên phải.
 */
import { useSyncExternalStore } from "react";
import type { OpenedFile } from "@/lib/client/files";
import type { FsFailure } from "./useFiles";

export interface FilesMemory {
  expanded: readonly string[];
  /** Thư mục cho "Tệp mới" (thư mục đang chọn trong cây). */
  folder: string;
  file: string | null;
  opened: OpenedFile | null;
  text: string;
}

export interface FileBufferEntry {
  readonly opened: OpenedFile | null;
  readonly text: string;
  readonly size: number;
  readonly loading: boolean;
  readonly error: FsFailure | null;
}

export interface TreeMemoryEntry {
  readonly expanded: readonly string[];
  readonly folder: string;
  readonly version: number;
}

const memory = new Map<string, FilesMemory>();
const buffers = new Map<string, FileBufferEntry>();
const trees = new Map<string, TreeMemoryEntry>();

const listeners = new Set<() => void>();
let rev = 0;
const emit = () => {
  rev += 1;
  for (const fn of listeners) fn();
};

const prefixOf = (host: string, workspaceId: string): string => `${JSON.stringify([host, workspaceId]).slice(0, -1)},`;
const keyOf = (host: string, workspaceId: string, cwd: string): string => JSON.stringify([host, workspaceId, cwd]);
const bufferKey = (host: string, workspaceId: string, root: string, file: string): string => JSON.stringify([host, workspaceId, root, file]);
const treeKey = (host: string, workspaceId: string, root: string): string => JSON.stringify([host, workspaceId, root]);

export const fileBuffers = {
  get: (host: string, workspaceId: string, root: string, file: string): FileBufferEntry | undefined =>
    buffers.get(bufferKey(host, workspaceId, root, file)),
  set: (host: string, workspaceId: string, root: string, file: string, value: FileBufferEntry): void => {
    buffers.set(bufferKey(host, workspaceId, root, file), value);
    emit();
  },
  patch: (host: string, workspaceId: string, root: string, file: string, partial: Partial<FileBufferEntry>): void => {
    const k = bufferKey(host, workspaceId, root, file);
    const prev = buffers.get(k) ?? { opened: null, text: "", size: 0, loading: false, error: null };
    buffers.set(k, { ...prev, ...partial });
    emit();
  },
  isDirty: (host: string, workspaceId: string, root: string, file: string): boolean => {
    const entry = buffers.get(bufferKey(host, workspaceId, root, file));
    return Boolean(entry && entry.opened !== null && entry.opened.text !== entry.text);
  },
  delete: (host: string, workspaceId: string, root: string, file: string): void => {
    if (buffers.delete(bufferKey(host, workspaceId, root, file))) emit();
  },
  /** Preserves unsaved edits when a file or its ancestor folder is renamed. */
  remap: (host: string, workspaceId: string, root: string, from: string, to: string): void => {
    const prefix = `${JSON.stringify([host, workspaceId, root]).slice(0, -1)},`;
    const updates: [string, string, FileBufferEntry][] = [];
    for (const [k, entry] of buffers.entries()) {
      if (!k.startsWith(prefix)) continue;
      const parsed = JSON.parse(k) as [string, string, string, string];
      const file = parsed[3];
      if (file === from || file.startsWith(`${from}/`)) {
        const nextFile = file === from ? to : `${to}${file.slice(from.length)}`;
        updates.push([k, bufferKey(host, workspaceId, root, nextFile), entry]);
      }
    }
    if (updates.length === 0) return;
    for (const [oldK] of updates) buffers.delete(oldK);
    for (const [, newK, entry] of updates) buffers.set(newK, entry);
    emit();
  },
  dropPrefix: (host: string, workspaceId: string, root: string, target: string): void => {
    const prefix = `${JSON.stringify([host, workspaceId, root]).slice(0, -1)},`;
    let changed = false;
    for (const k of [...buffers.keys()]) {
      if (!k.startsWith(prefix)) continue;
      const parsed = JSON.parse(k) as [string, string, string, string];
      const file = parsed[3];
      if (file === target || file.startsWith(`${target}/`)) {
        buffers.delete(k);
        changed = true;
      }
    }
    if (changed) emit();
  },
  subscribe: (fn: () => void): (() => void) => {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
  getVersion: (): number => rev,
};

export const treeMemory = {
  get: (host: string, workspaceId: string, root: string): TreeMemoryEntry =>
    trees.get(treeKey(host, workspaceId, root)) ?? { expanded: [], folder: "", version: 0 },
  set: (host: string, workspaceId: string, root: string, value: TreeMemoryEntry): void => {
    trees.set(treeKey(host, workspaceId, root), value);
    emit();
  },
  expand: (host: string, workspaceId: string, root: string, dir: string, selectFolder = true): void => {
    const prev = treeMemory.get(host, workspaceId, root);
    const expanded = dir !== "" && !prev.expanded.includes(dir) ? [...prev.expanded, dir] : prev.expanded;
    const folder = selectFolder ? dir : prev.folder;
    trees.set(treeKey(host, workspaceId, root), { ...prev, expanded, folder });
    emit();
  },
  bump: (host: string, workspaceId: string, root: string): void => {
    const prev = treeMemory.get(host, workspaceId, root);
    trees.set(treeKey(host, workspaceId, root), { ...prev, version: prev.version + 1 });
    emit();
  },
};

export function useFileBuffersVersion(): number {
  return useSyncExternalStore(fileBuffers.subscribe, fileBuffers.getVersion, fileBuffers.getVersion);
}

export const filesMemory = {
  get: (host: string, workspaceId: string, cwd: string): FilesMemory | undefined => memory.get(keyOf(host, workspaceId, cwd)),
  set: (host: string, workspaceId: string, cwd: string, value: FilesMemory): void => { memory.set(keyOf(host, workspaceId, cwd), value); },
  /** Có file nào của workspace đang sửa dở không (cả bộ nhớ cũ và đa tab mới). */
  hasUnsaved: (host: string, workspaceId: string): boolean => {
    const pfx = prefixOf(host, workspaceId);
    for (const [key, value] of memory.entries()) {
      if (key.startsWith(pfx) && value.opened !== null && value.opened.text !== value.text) return true;
    }
    for (const [key, value] of buffers.entries()) {
      if (key.startsWith(pfx) && value.opened !== null && value.opened.text !== value.text) return true;
    }
    return false;
  },
  /** Đóng tab: quên mọi phiên của workspace. */
  forget: (host: string, workspaceId: string): void => {
    const pfx = prefixOf(host, workspaceId);
    for (const key of [...memory.keys()]) if (key.startsWith(pfx)) memory.delete(key);
    for (const key of [...buffers.keys()]) if (key.startsWith(pfx)) buffers.delete(key);
    for (const key of [...trees.keys()]) if (key.startsWith(pfx)) trees.delete(key);
    emit();
  },
};
