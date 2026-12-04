/*
 * "Tệp mới" của tab Files: một ô tên trong thư mục đang chọn. Tạo bằng `fs.write` không có
 * `baseMtimeMs` — adapter từ chối (`fs_exists`) nếu tên đã có, nên không bao giờ đè file cũ.
 */
import { useState, type FormEvent } from "react";
import { toast } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { joinPath, newFileProblem } from "@/lib/client/files";
import { Btn } from "@/components/git/shared";
import { failureOf, fsCall, fsFailureText } from "./useFiles";
import { useHost } from "@/lib/client/hosts";

export interface NewFileFormProps {
  root: string;
  folder: string;
  /** Tên đã có trong thư mục (để báo trùng trước khi gửi). */
  taken: readonly string[];
  onCreated: (file: string) => void;
  onCancel: () => void;
}

export function NewFileForm({ root, folder, taken, onCreated, onCancel }: NewFileFormProps) {
  const session = useHost();
  const { t } = useT();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const problem = newFileProblem(name, taken);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setTouched(true);
    if (problem !== null || busy) return;
    const file = joinPath(folder, name.trim());
    setBusy(true);
    try {
      await fsCall(session, "fs.write", root, { file, text: "" });
      toast({ tone: "ok", message: t("files.created", { file }) });
      onCreated(file);
    } catch (failure) {
      toast({ tone: "danger", message: fsFailureText(t, failureOf(failure)) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="hv-files__new" onSubmit={(event) => void submit(event)} data-testid="files-new-form">
      <label className="hv-git-note" htmlFor="hv-files-new-name">{t("files.newFileIn", { dir: folder === "" ? "/" : folder })}</label>
      <input
        id="hv-files-new-name"
        className="hv-git-input"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Escape") onCancel(); }}
        placeholder={t("files.newFileName")}
        aria-invalid={touched && problem !== null}
        autoFocus
        spellCheck={false}
        data-testid="files-new-name"
      />
      {touched && problem !== null && <p className="hv-git-problem">{t(`files.problem.${problem}`)}</p>}
      <div className="hv-files__new-actions">
        <Btn tone="primary" type="submit" busy={busy}>{t("files.create")}</Btn>
        <Btn onClick={onCancel}>{t("common.cancel")}</Btn>
      </div>
    </form>
  );
}
