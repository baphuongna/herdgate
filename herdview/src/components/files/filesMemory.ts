/*
 * Bộ nhớ của tab Files (đợt 7) — nằm ngoài React và ngoài phần tải lười.
 *
 * Thân tab bị gỡ mỗi khi người dùng bấm về terminal (tab Herdr), nên trạng thái của editor (file đang
 * mở, chỗ đang sửa dở, thư mục đang mở) phải sống ở đây; lần hiện lại sẽ lấy về y nguyên.
 * Khoá theo workspace + thư mục pane: mở Files từ pane khác là một phiên khác.
 * Hàng tab dùng `hasUnsaved` để hỏi trước khi ✕ đóng tab làm mất chỗ sửa dở.
 */
import type { OpenedFile } from "@/lib/client/files";

export interface FilesMemory {
  expanded: readonly string[];
  /** Thư mục cho "Tệp mới" (thư mục đang chọn trong cây). */
  folder: string;
  file: string | null;
  opened: OpenedFile | null;
  text: string;
}

const memory = new Map<string, FilesMemory>();
const keyOf = (workspaceId: string, cwd: string): string => `${workspaceId}\n${cwd}`;

export const filesMemory = {
  get: (workspaceId: string, cwd: string): FilesMemory | undefined => memory.get(keyOf(workspaceId, cwd)),
  set: (workspaceId: string, cwd: string, value: FilesMemory): void => { memory.set(keyOf(workspaceId, cwd), value); },
  /** Có file nào của workspace đang sửa dở không. */
  hasUnsaved: (workspaceId: string): boolean =>
    [...memory.entries()].some(([key, value]) => key.startsWith(`${workspaceId}\n`) && value.opened !== null && value.opened.text !== value.text),
  /** Đóng tab: quên mọi phiên của workspace. */
  forget: (workspaceId: string): void => {
    for (const key of [...memory.keys()]) if (key.startsWith(`${workspaceId}\n`)) memory.delete(key);
  },
};
