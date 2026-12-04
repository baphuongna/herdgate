/*
 * Git của một pane (blueprint §13.9, đợt 6): mở từ menu ⋯ của pane trong Workbench (GitPanel),
 * bắt đầu ở worktree chứa thư mục của pane. Repo là các worktree Herdr TUI biết (`worktree.list`), và git trong repo đó
 * — thay đổi, lịch sử, nhánh + stash, remote + pull request, worktree. Git chạy trên host qua
 * adapter herdview (adapter/git.ts), chỉ trong các thư mục Herdr liệt kê.
 *
 * Đọc cần scope read; mọi nút ghi chỉ hiện khi thiết bị có scope act (server vẫn kiểm lại).
 * Status được đọc lại mỗi 10 giây khi tab đang được nhìn, và ngay sau mỗi thao tác.
 */
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import "@/styles/git.css";
import { Empty, Segmented } from "@/components/kit";
import { usePrefState } from "@/components/settings/shared";
import { useT } from "@/lib/i18n";
import { useHost, useSession } from "@/lib/client/hosts";
import { pickRepo, repoGroups } from "@/lib/client/git";
import { readGitStatus } from "@/lib/protocol/git";
import { useGitAction, useGitQuery, useGitRepos } from "./useGit";
import { Btn, Loaded } from "./shared";
import { ChangesTab } from "./ChangesTab";
import { HistoryTab } from "./HistoryTab";
import { BranchesTab } from "./BranchesTab";
import { SyncTab } from "./SyncTab";
import { WorktreesTab } from "./WorktreesTab";

type GitTab = "changes" | "history" | "branches" | "sync" | "worktrees";
const TABS: readonly GitTab[] = ["changes", "history", "branches", "sync", "worktrees"];
const isTab = (value: string): value is GitTab => (TABS as readonly string[]).includes(value);
const POLL_MS = 10_000;

export interface GitViewProps {
  /** Worktree mở đầu tiên: worktree chứa thư mục của pane đã mở Git. */
  initialPath: string;
}

export function GitView({ initialPath }: GitViewProps) {
  const session = useHost();
  const { t } = useT();
  const state = useSession();
  const online = state.status === "online";
  const [treesVersion, setTreesVersion] = useState(0);
  const repos = useGitRepos(online, treesVersion);
  const [storedTab, setTab] = usePrefState<string>("git.tab", "changes");
  const tab: GitTab = isTab(storedTab) ? storedTab : "changes";
  // Chọn worktree khác (ô chọn, tab Worktrees) chỉ có hiệu lực trong lần mở này; lần sau lại theo pane.
  const [chosenRepo, setRepo] = useState(initialPath);
  const trees = repos.phase === "ready" ? repos.data : [];
  const path = pickRepo(trees, chosenRepo);

  // `version`: sau mỗi thao tác mọi query đọc lại; `tick`: lượt poll chỉ đọc lại status.
  const [version, setVersion] = useState(0);
  const [tick, setTick] = useState(0);
  const bump = useCallback(() => setVersion((n) => n + 1), []);
  const { busy, run } = useGitAction(bump);
  useEffect(() => {
    if (!online || path === null) return;
    const poll = (): void => { if (document.visibilityState === "visible") setTick((n) => n + 1); };
    const timer = window.setInterval(poll, POLL_MS);
    return () => window.clearInterval(timer);
  }, [online, path]);
  const status = useGitQuery(path, "git.status", {}, readGitStatus, version + tick);
  const canAct = session.canAct;

  return (
    <section className="hv-git" aria-label={t("git.title")} data-testid="git-view">
      <header className="hv-git__bar">
        {trees.length > 0 && path !== null && (
          <label className="hv-git__repo">
            <select className="hv-git-input" aria-label={t("git.repo")} value={path} onChange={(event) => setRepo(event.target.value)} data-testid="git-repo">
              {repoGroups(trees).map((group) => (
                <optgroup key={group.repoKey} label={group.repoName}>
                  {group.trees.map((tree) => <option key={tree.path} value={tree.path}>{`${tree.label}${tree.branch ? ` · ${tree.branch}` : ""}`}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        {status.phase === "ready" && (
          <span className="hv-git__branch" data-testid="git-branch">
            {status.data.branch ?? t("git.worktrees.detached")}
            {(status.data.ahead > 0 || status.data.behind > 0) && <span className="hv-git-dir">{t("git.aheadBehind", { ahead: status.data.ahead, behind: status.data.behind })}</span>}
          </span>
        )}
        <Btn className="hv-git__refresh" aria-label={t("git.refresh")} title={t("git.refresh")} disabled={path === null} onClick={() => { bump(); setTreesVersion((n) => n + 1); }}>
          <RefreshCw size={14} aria-hidden="true" />
        </Btn>
        <Segmented<GitTab> label={t("git.tabs")} options={TABS.map((value) => ({ value, label: t(`git.tab.${value}`) }))} value={tab} onChange={setTab} kind="tabs" />
      </header>
      <div className="hv-git__body">
        {!online ? <Empty message={t("git.offline")} /> : (
          <Loaded load={repos} testId="git-repos">
            {() => path === null ? <Empty message={t("git.noRepos")} text={t("git.noReposHint")} testId="git-no-repos" /> : (
              tab === "history" ? <HistoryTab path={path} version={version} />
              : tab === "worktrees" ? <WorktreesTab path={path} trees={trees} canAct={canAct} busy={busy} run={run} onChanged={() => setTreesVersion((n) => n + 1)} onPick={setRepo} />
              : tab === "branches" ? <BranchesTab path={path} canAct={canAct} version={version} busy={busy} run={run} />
              : (
                <Loaded load={status} testId="git-status">
                  {(data) => tab === "sync"
                    ? <SyncTab path={path} status={data} canAct={canAct} version={version} busy={busy} run={run} />
                    : <ChangesTab path={path} status={data} canAct={canAct} version={version} busy={busy} run={run} />}
                </Loaded>
              )
            )}
          </Loaded>
        )}
      </div>
    </section>
  );
}
