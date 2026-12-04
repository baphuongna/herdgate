/*
 * File đang mở trong tab Files: đọc (`fs.read`), sửa trong bộ nhớ, lưu (`fs.write` kèm mtime lúc đọc).
 *
 * Ví dụ một lượt lưu bị đụng: mở a.ts (mtime 100) → sửa → agent lưu a.ts (mtime 120) → bấm Lưu
 *   → adapter trả `fs_conflict` → `conflict = true` (hộp hỏi Ghi đè) → save(true) → ghi, mtime mới.
 * Đọc chậm của file cũ không bao giờ đè lên file vừa chọn (mỗi lần đọc có số lượt).
 */
import { useCallback, useRef, useState } from "react";
import { toast } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { diskText, openedFile, type OpenedFile } from "@/lib/client/files";
import { readFsFile, readFsWritten } from "@/lib/protocol/fs";
import { failureOf, fsCall, fsFailureText, type FsFailure } from "./useFiles";
import { useHost } from "@/lib/client/hosts";

export interface OpenFileStart {
  file: string | null;
  opened: OpenedFile | null;
  text: string;
}

export function useOpenFile(root: string, start: OpenFileStart) {
  const session = useHost();
  const { t } = useT();
  const [file, setFile] = useState(start.file);
  const [opened, setOpened] = useState(start.opened);
  const [text, setText] = useState(start.text);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<FsFailure | null>(null);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const turn = useRef(0);

  /** Mở (hoặc đọc lại) một file; bỏ mọi chỗ sửa dở — hỏi trước là việc của người gọi. */
  const open = useCallback(async (next: string): Promise<void> => {
    const mine = ++turn.current;
    setFile(next);
    setLoading(true);
    setError(null);
    setConflict(false);
    try {
      const read = readFsFile(await fsCall(session, "fs.read", root, { file: next }));
      if (mine !== turn.current) return;
      const fresh = openedFile(read.text, read.mtimeMs);
      setOpened(fresh);
      setText(fresh.text);
    } catch (failure) {
      if (mine !== turn.current) return;
      setOpened(null);
      setText("");
      setError(failureOf(failure));
    } finally {
      if (mine === turn.current) setLoading(false);
    }
  }, [root]);

  /** Đóng file (về cây trên điện thoại); bỏ chỗ sửa dở — hỏi trước là việc của người gọi. */
  const close = useCallback((): void => {
    turn.current += 1;
    setFile(null);
    setOpened(null);
    setText("");
    setError(null);
    setLoading(false);
    setConflict(false);
  }, []);

  /** Lưu lên host. `force` ghi đè dù file đã đổi từ lúc mở (sau khi người dùng đồng ý). */
  const save = useCallback(async (force = false): Promise<void> => {
    if (file === null || opened === null || saving) return;
    const snapshot = text;
    setSaving(true);
    try {
      const raw = await fsCall(session, "fs.write", root, { file, text: diskText(opened, snapshot), baseMtimeMs: opened.mtimeMs, force });
      setOpened({ ...opened, text: snapshot, mtimeMs: readFsWritten(raw).mtimeMs });
      setConflict(false);
      toast({ tone: "ok", message: t("files.saved", { file }) });
    } catch (failure) {
      const known = failureOf(failure);
      if (known.code === "fs_conflict") setConflict(true);
      else toast({ tone: "danger", message: fsFailureText(t, known) });
    } finally {
      setSaving(false);
    }
  }, [file, opened, root, saving, t, text]);

  return { file, opened, text, setText, loading, error, saving, conflict, setConflict, open, close, save };
}
