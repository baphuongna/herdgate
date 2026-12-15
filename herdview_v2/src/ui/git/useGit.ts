/*
 * Màn Git — phần nối với backend: danh sách worktree (`worktree.list` của Herdr) và mỗi lời gọi
 * `git.*` (adapter chạy git trên host, xem adapter/git.ts). Không giữ gì ngoài bộ nhớ của màn.
 *
 * Ví dụ: tab Changes gọi useGitQuery(path, "git.status", {}, readGitStatus) → { data } ; người dùng
 * bấm Stage → run("git.stage", {files}) → toast lời git → bump() → mọi query của repo đọc lại.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useHost, useSession, type HostSession } from "@/lib/client/hosts";
import { worktreesFrom } from "@/ui/workbench/s5";
import { gitReadTextBatch, isGitUnavailable, repoForCwd, type RepoRef } from "@/lib/client/git";
import { readGitStatus, type GitMethod, type GitText } from "@/lib/protocol/git";

export interface GitFailure {
  code: string | undefined;
  message: string;
}

export const failureOf = (error: unknown): GitFailure => ({
  code: (error as { code?: unknown } | null)?.code as string | undefined,
  message: error instanceof Error ? error.message : String(error),
});

export type GitLoad<T> =
  | { phase: "loading" }
  | { phase: "ready"; data: T }
  | { phase: "unavailable" }
  | { phase: "error"; failure: GitFailure };

/** Worktree Herdr biết; đọc lại khi `version` đổi (sau khi tạo/xoá worktree). */
export function useGitRepos(online: boolean, version: number): GitLoad<RepoRef[]> {
  const session = useHost();
  const [load, setLoad] = useState<GitLoad<RepoRef[]>>({ phase: "loading" });
  useEffect(() => {
    if (!online) return;
    let alive = true;
    void (async () => {
      try {
        const trees = worktreesFrom(await session.listWorktrees());
        if (alive) setLoad({ phase: "ready", data: trees });
      } catch (error) {
        if (!alive) return;
        const failure = failureOf(error);
        setLoad(isGitUnavailable(failure.code) ? { phase: "unavailable" } : { phase: "error", failure });
      }
    })();
    return () => { alive = false; };
  }, [online, version]);
  return load;
}

/** Một lời gọi `git.*` thô (thiết bị tự đọc lại kết quả bằng `readGit*`). */
export async function gitCall(session: HostSession, method: GitMethod, path: string, params: Record<string, unknown> = {}): Promise<unknown> {
  return session.rpc("tui", method, { ...params, path });
}

export interface GitTextData extends GitText {
  hasMore: boolean;
  loadedBytes: number;
  totalBytes: number | null;
  loadingMore: boolean;
  loadMore: () => void;
}

/**
 * Đọc diff / commit phân mảnh cho DiffTabView: tự nạp trọn tới 512 KiB đầu rồi cho bấm "Tải thêm"
 * (mỗi lần +512 KiB, tới trần 4 MiB) để không vượt khung 256 KiB và không làm treo trình duyệt.
 */
export function useGitText(
  path: string | null,
  method: "git.diff" | "git.show",
  params: Record<string, unknown>,
  version: number,
): GitLoad<GitTextData> {
  const session = useHost();
  const query = JSON.stringify(params);
  const shown = JSON.stringify([path, method, query]);
  const runIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const nextOffsetRef = useRef<number | null>(null);
  const [state, setState] = useState<{ query: string; load: GitLoad<Omit<GitTextData, "loadMore">> }>({
    query: shown,
    load: { phase: "loading" },
  });

  useEffect(() => {
    if (path === null) return;
    const runId = ++runIdRef.current;
    loadingMoreRef.current = false;
    nextOffsetRef.current = null;
    void (async () => {
      try {
        const batch = await gitReadTextBatch(session, method, path, JSON.parse(query) as Record<string, unknown>);
        if (runIdRef.current !== runId) return;
        nextOffsetRef.current = batch.nextOffset;
        setState({
          query: shown,
          load: {
            phase: "ready",
            data: {
              text: batch.text,
              truncated: batch.truncated,
              hasMore: batch.nextOffset !== null,
              loadedBytes: batch.loadedBytes,
              totalBytes: batch.totalBytes,
              loadingMore: false,
            },
          },
        });
      } catch (error) {
        if (runIdRef.current !== runId) return;
        const failure = failureOf(error);
        setState({ query: shown, load: isGitUnavailable(failure.code) ? { phase: "unavailable" } : { phase: "error", failure } });
      }
    })();
    return () => { runIdRef.current += 1; };
  }, [session, path, method, query, shown, version]);

  const loadMore = useCallback(() => {
    const startOffset = nextOffsetRef.current;
    if (path === null || startOffset === null || loadingMoreRef.current) return;
    const runId = runIdRef.current;
    loadingMoreRef.current = true;
    setState((prev) =>
      prev.query === shown && prev.load.phase === "ready"
        ? { ...prev, load: { phase: "ready", data: { ...prev.load.data, loadingMore: true } } }
        : prev,
    );
    void (async () => {
      try {
        const batch = await gitReadTextBatch(session, method, path, JSON.parse(query) as Record<string, unknown>, startOffset);
        if (runIdRef.current !== runId) return;
        nextOffsetRef.current = batch.nextOffset;
        setState((prev) => {
          if (prev.query !== shown || prev.load.phase !== "ready") return prev;
          return {
            query: shown,
            load: {
              phase: "ready",
              data: {
                text: prev.load.data.text + batch.text,
                truncated: batch.truncated,
                hasMore: batch.nextOffset !== null,
                loadedBytes: batch.loadedBytes,
                totalBytes: batch.totalBytes ?? prev.load.data.totalBytes,
                loadingMore: false,
              },
            },
          };
        });
      } catch {
        if (runIdRef.current !== runId) return;
        setState((prev) =>
          prev.query === shown && prev.load.phase === "ready"
            ? { ...prev, load: { phase: "ready", data: { ...prev.load.data, loadingMore: false } } }
            : prev,
        );
      } finally {
        if (runIdRef.current === runId) loadingMoreRef.current = false;
      }
    })();
  }, [session, path, method, query, shown]);

  if (state.query !== shown) return { phase: "loading" };
  if (state.load.phase !== "ready") return state.load;
  return { phase: "ready", data: { ...state.load.data, loadMore } };
}

/**
 * Đọc một lệnh git của repo `path`; đọc lại khi `version` hoặc tham số đổi.
 * Đọc lại CÙNG truy vấn (poll, sau thao tác) giữ dữ liệu cũ đến khi có kết quả mới; đổi repo hay
 * tham số (chọn file khác) thì hiện trạng thái tải — không bao giờ vẽ diff của file A dưới tên file B.
 */
export function useGitQuery<T>(path: string | null, method: GitMethod, params: Record<string, unknown>, read: (raw: unknown) => T, version: number): GitLoad<T> {
  const session = useHost();
  // Khoá truy vấn = chính tham số (JSON): đổi file/trang → khoá khác → effect chạy lại.
  const query = JSON.stringify(params);
  const shown = JSON.stringify([path, method, query]);
  const [state, setState] = useState<{ query: string; load: GitLoad<T> }>({ query: shown, load: { phase: "loading" } });
  const reader = useRef(read);
  reader.current = read;
  useEffect(() => {
    if (path === null) return;
    let alive = true;
    void (async () => {
      try {
        const raw = await gitCall(session, method, path, JSON.parse(query) as Record<string, unknown>);
        if (alive) setState({ query: shown, load: { phase: "ready", data: reader.current(raw) } });
      } catch (error) {
        if (!alive) return;
        const failure = failureOf(error);
        setState({ query: shown, load: isGitUnavailable(failure.code) ? { phase: "unavailable" } : { phase: "error", failure } });
      }
    })();
    return () => { alive = false; };
  }, [path, method, query, shown, version]);
  return state.query === shown ? state.load : { phase: "loading" };
}

/**
 * Số file đã đổi của repo chứa `cwd`, cho huy hiệu của tab Git ở thanh bên phải (learn-08). `enabled` là "thanh
 * đang mở": đóng thì không đọc gì cả. Dùng lại đúng hai bước của tab Changes (`worktree.list` rồi `git.status`)
 * qua `useGitRepos` / `useGitQuery`, không thêm một đường đọc thứ hai.
 */
export function useGitChangedCount(cwd: string, enabled: boolean): number | null {
  const state = useSession();
  const online = enabled && state.status === "online";
  const repos = useGitRepos(online, 0);
  const path = repos.phase === "ready" ? repoForCwd(repos.data, cwd) : null;
  const status = useGitQuery(path, "git.status", {}, readGitStatus, 0);
  return status.phase === "ready" ? status.data.files.length : null;
}

/** Một thao tác ghi đang chạy (tên nút) để khoá các nút khác; `run` trả lời git hoặc ném GitFailure. */
export function useGitAction(onDone: () => void): { busy: string | null; run: (label: string, task: () => Promise<unknown>) => Promise<unknown> } {
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async (label: string, task: () => Promise<unknown>): Promise<unknown> => {
    setBusy(label);
    try {
      return await task();
    } catch (error) {
      throw failureOf(error);
    } finally {
      setBusy(null);
      onDone();
    }
  }, [onDone]);
  return { busy, run };
}
