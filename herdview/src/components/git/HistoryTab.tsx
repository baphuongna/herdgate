/*
 * Tab History: commit của nhánh hiện tại (`tree-view` một cấp của book), 50 commit mỗi trang;
 * chọn một commit → `git.show` (thống kê + patch) trong `code-block`.
 *
 * O9-4: TRÊN danh sách commit là khối bằng chứng phát hành (`ReleaseHistory`, tải lười cùng chunk này) —
 * mốc Git ở dưới, chứng từ phát hành ở trên, và chứng từ không tự gắn vào commit nào (§3.2: ref Git không
 * có id của release). Chọn một release mở `ReleaseChecklist` của ĐÚNG releaseId đó.
 */
import { useEffect, useState } from "react";
import { TreeView } from "@tavrix/components/tree-view/index";
import "@tavrix/components/tree-view/index.css";
import { CodeBlock } from "@tavrix/components/code-block/index";
import "@tavrix/components/code-block/index.css";
import { Empty } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { ReleaseHistory } from "@/components/release/ReleaseHistory";
import { ReleaseChecklist } from "@/components/release/ReleaseChecklist";
import { addedLines, shortHash } from "@/lib/client/git";
import { readGitCommits, readGitText, type GitCommit } from "@/lib/protocol/git";
import { useGitQuery } from "./useGit";
import { Btn, Loaded, useAge } from "./shared";

const PAGE = 50;

export function HistoryTab({ path, version }: { path: string; version: number }) {
  const { t } = useT();
  const age = useAge();
  const [pages, setPages] = useState(1);
  const [picked, setPicked] = useState<string | null>(null);
  // O9-4: release đang mở trong sheet (id của kho), không phải commit đang xem.
  const [release, setRelease] = useState<string | null>(null);
  // Repo khác: bắt đầu lại từ trang đầu, không giữ commit đã chọn của repo trước.
  useEffect(() => { setPages(1); setPicked(null); }, [path]);
  const load = useGitQuery(path, "git.log", { limit: Math.min(PAGE * pages, 200) }, readGitCommits, version);
  return (
    <>
      <ReleaseHistory selected={release} onOpen={setRelease} />
      <ReleaseChecklist releaseId={release} onClose={() => setRelease(null)} />
      <Loaded load={load} testId="git-history">
        {(commits) => commits.length === 0 ? <Empty message={t("git.history.empty")} testId="git-history-empty" /> : (
          <div className="hv-git-split" data-testid="git-history">
            <div className="hv-git-side">
              <TreeView
                items={commits.map((commit) => ({
                  id: commit.hash,
                  label: commit.subject || t("git.history.noSubject"),
                  meta: <span className="hv-git-dir">{`${shortHash(commit.hash)} · ${commit.author} · ${age(commit.at)}`}</span>,
                }))}
                selected={picked ?? commits[0]!.hash}
                guides={false}
                onSelect={(id) => setPicked(id)}
                aria-label={t("git.history.aria")}
              />
              {commits.length >= PAGE * pages && PAGE * pages < 200 && <Btn onClick={() => setPages((n) => n + 1)}>{t("git.history.more")}</Btn>}
            </div>
            <div className="hv-git-main">
              <Commit path={path} commit={commits.find((c) => c.hash === picked) ?? commits[0]!} version={version} />
            </div>
          </div>
        )}
      </Loaded>
    </>
  );
}

function Commit({ path, commit, version }: { path: string; commit: GitCommit; version: number }) {
  const { t } = useT();
  const load = useGitQuery(path, "git.show", { commit: commit.hash }, readGitText, version);
  return (
    <>
      {commit.refs.length > 0 && (
        <p className="hv-git-refs">{commit.refs.map((ref) => <span key={ref} className="hv-git-ref">{ref}</span>)}</p>
      )}
      <Loaded load={load} testId="git-show">
        {(shown) => (
          <>
            <CodeBlock code={shown.text} language="diff" filename={shortHash(commit.hash)} highlightLines={addedLines(shown.text)} maxHeight="62vh" />
            {shown.truncated && <p className="hv-git-note">{t("git.diffTruncated")}</p>}
          </>
        )}
      </Loaded>
    </>
  );
}
