/*
 * Tab Files — phần nối với backend: mỗi lời gọi `fs.*` (adapter đọc/ghi trên host, xem adapter/fs.ts)
 * và danh sách thư mục của cây, tải lười từng thư mục khi nó được mở.
 *
 * Ví dụ: cây mở "src" → useListings thấy "src" chưa có → `fs.list { dir: "src" }` → listings["src"]
 * = { phase: "ready", data: { entries: [...] } }. Bấm làm mới (version + 1) → đọc lại mọi thư mục đã
 * mở, giữ danh sách cũ trên màn cho tới khi có danh sách mới.
 */
import { useEffect, useRef, useState } from "react";
import { type HostSession } from "@/lib/client/hosts";
import { knownFsError } from "@/lib/client/files";
import { readFsListing, type FsListing, type FsMethod } from "@/lib/protocol/fs";
import type { Translator } from "@/lib/i18n";
import { failureOf, type GitFailure } from "@/components/git/useGit";
import { useHost } from "@/lib/client/hosts";

export type FsFailure = GitFailure;
export { failureOf };

export type Listing = { phase: "loading" } | { phase: "ready"; data: FsListing } | { phase: "error"; failure: FsFailure };

/** Một lời gọi `fs.*` thô trong worktree `root` (thiết bị tự đọc lại kết quả bằng `readFs*`). */
export async function fsCall(session: HostSession, method: FsMethod, root: string, params: Record<string, unknown> = {}): Promise<unknown> {
  return session.rpc("tui", method, { ...params, path: root });
}

/** Chữ cho người đọc từ một lỗi file: câu riêng cho mã đã biết, lời adapter cho phần còn lại. */
export function fsFailureText(t: Translator["t"], failure: FsFailure): string {
  const known = knownFsError(failure.code);
  return known ? t(`files.error.${known}`) : failure.message || t("files.error.generic");
}

/** Danh sách của gốc ("") và mọi thư mục `dirs` đang mở; đọc lại hết khi `version` đổi. */
export function useListings(root: string, dirs: readonly string[], version: number): Readonly<Record<string, Listing>> {
  const session = useHost();
  const [listings, setListings] = useState<Record<string, Listing>>({});
  // Thư mục → lượt `version` đã hỏi, để mỗi thư mục chỉ được hỏi một lần mỗi lượt.
  const asked = useRef(new Map<string, number>());
  const dirsKey = ["", ...dirs].join("\n");
  useEffect(() => {
    for (const dir of new Set(dirsKey.split("\n"))) {
      if (asked.current.get(dir) === version) continue;
      asked.current.set(dir, version);
      setListings((current) => (current[dir] ? current : { ...current, [dir]: { phase: "loading" } }));
      void fsCall(session, "fs.list", root, { dir }).then(
        (raw) => setListings((current) => ({ ...current, [dir]: { phase: "ready", data: readFsListing(raw) } })),
        (error: unknown) => setListings((current) => ({ ...current, [dir]: { phase: "error", failure: failureOf(error) } })),
      );
    }
  }, [root, dirsKey, version]);
  return listings;
}
