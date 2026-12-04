/*
 * Nội dung tab Files của một pane (tải lười từ paneTools.tsx): tìm worktree Herdr chứa thư mục của
 * pane rồi mở FilesView ở đó. Thư mục không nằm trong worktree nào thì nói rõ, không đoán.
 * Cả đọc cũng cần scope act (worktree có thể chứa bí mật), nên thiết bị chỉ xem thấy một ghi chú.
 */
import { Empty } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { useHost, useSession } from "@/lib/client/hosts";
import { repoForCwd } from "@/lib/client/git";
import { dirInWorktree } from "@/lib/client/files";
import { useGitRepos } from "@/components/git/useGit";
import { Loaded } from "@/components/git/shared";
import { FilesView } from "./FilesView";

export function PaneFiles({ cwd, workspaceId }: { cwd: string; workspaceId: string }) {
  const session = useHost();
  const { t } = useT();
  const online = useSession().status === "online";
  const repos = useGitRepos(online, 0);
  if (!online) return <Empty message={t("files.offline")} testId="files-pane-offline" />;
  if (!session.canAct) return <Empty message={t("files.title")} text={t("files.readOnly")} testId="files-readonly" />;
  return (
    <Loaded load={repos} testId="files-pane-repos">
      {(trees) => {
        const root = repoForCwd(trees, cwd);
        const startDir = root === null ? null : dirInWorktree(root, cwd);
        return root === null || startDir === null
          ? <Empty message={t("files.notRepo")} text={t("files.notRepoHint", { cwd })} testId="files-pane-no-repo" />
          : <FilesView root={root} startDir={startDir} workspaceId={workspaceId} cwd={cwd} />;
      }}
    </Loaded>
  );
}
