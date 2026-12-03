/*
 * Nội dung panel Git của một pane (tải lười từ paneTools.tsx): tìm worktree Herdr chứa thư mục
 * của pane rồi mở GitView ở đó. Thư mục không nằm trong worktree nào thì nói rõ, không đoán repo.
 */
import { Empty } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/client/session";
import { repoForCwd } from "@/lib/client/git";
import { useGitRepos } from "./useGit";
import { Loaded } from "./shared";
import { GitView } from "./GitView";

export function PaneGit({ cwd }: { cwd: string }) {
  const { t } = useT();
  const online = useSession().status === "online";
  const repos = useGitRepos(online, 0);
  if (!online) return <Empty message={t("git.offline")} testId="git-pane-offline" />;
  return (
    <Loaded load={repos} testId="git-pane-repos">
      {(trees) => {
        const path = repoForCwd(trees, cwd);
        return path === null
          ? <Empty message={t("git.notRepo")} text={t("git.notRepoHint", { cwd })} testId="git-pane-no-repo" />
          : <GitView initialPath={path} />;
      }}
    </Loaded>
  );
}
