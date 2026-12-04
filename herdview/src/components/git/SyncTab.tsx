/*
 * Tab Remote: fetch / pull / push của nhánh hiện tại và pull request (qua `gh` trên host).
 *
 * Mọi lệnh remote chạy không hỏi mật khẩu (adapter đặt GIT_TERMINAL_PROMPT=0): host phải có sẵn
 * SSH agent hoặc credential helper. Thiếu thì lời git ("Authentication failed…") hiện trong toast.
 *
 * Ví dụ: nhánh "feat/x" chưa có upstream → nút Push đẩy kèm --set-upstream lên origin; nhánh đã đi
 *   lệch (rebase) → người dùng tick "force-with-lease" và xác nhận.
 */
import { useState } from "react";
import { ConfirmDialog, Empty } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { readGitPullRequests, readGitRemotes, type GitStatus } from "@/lib/protocol/git";
import { gitCall, useGitQuery } from "./useGit";
import { Btn, failureText, Loaded, ReadOnlyNote, useReport } from "./shared";
import { useHost } from "@/lib/client/hosts";

interface Props {
  path: string;
  status: GitStatus;
  canAct: boolean;
  version: number;
  busy: string | null;
  run: (label: string, task: () => Promise<unknown>) => Promise<unknown>;
}

export function SyncTab(props: Props) {
  return (
    <div className="hv-git-split" data-testid="git-sync">
      <div className="hv-git-side"><Remote {...props} /></div>
      <div className="hv-git-main"><PullRequests {...props} /></div>
    </div>
  );
}

function Remote({ path, status, canAct, version, busy, run }: Props) {
  const session = useHost();
  const { t } = useT();
  const report = useReport();
  const remotes = useGitQuery(path, "git.remotes", {}, readGitRemotes, version);
  const [rebase, setRebase] = useState(false);
  const [lease, setLease] = useState(false);
  const [confirmLease, setConfirmLease] = useState(false);
  const noUpstream = status.branch !== null && status.upstream === null;
  const go = (label: string, method: "git.fetch" | "git.pull" | "git.push", params: Record<string, unknown>) =>
    run(label, () => gitCall(session, method, path, params)).then((raw) => report.ok(raw, label), report.fail);
  const push = () => go(t("git.sync.push"), "git.push", noUpstream
    ? { branch: status.branch, setUpstream: true, forceWithLease: lease }
    : { forceWithLease: lease });
  return (
    <>
      <h3 className="hv-git-heading">{t("git.sync.title")}</h3>
      <p className="hv-git-note" data-testid="git-upstream">
        {status.branch === null ? t("git.sync.detached")
          : noUpstream ? t("git.sync.noUpstream", { branch: status.branch })
          : t("git.sync.tracking", { upstream: status.upstream ?? "", ahead: status.ahead, behind: status.behind })}
      </p>
      <Loaded load={remotes} testId="git-remotes">
        {(list) => list.length === 0 ? <p className="hv-git-note">{t("git.sync.noRemotes")}</p> : (
          <ul className="hv-git-list">
            {list.map((remote) => (
              <li key={remote.name} className="hv-git-item">
                <span className="hv-git-item__main">{remote.name}</span>
                <span className="hv-git-dir hv-git-url">{remote.url}</span>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
      {canAct ? (
        <div className="hv-git-form">
          <div className="hv-git-row">
            <Btn busy={busy === t("git.sync.fetch")} disabled={busy !== null} onClick={() => void go(t("git.sync.fetch"), "git.fetch", { prune: true })}>{t("git.sync.fetch")}</Btn>
            <Btn busy={busy === t("git.sync.pull")} disabled={busy !== null || noUpstream || status.branch === null} onClick={() => void go(t("git.sync.pull"), "git.pull", { rebase })}>{t("git.sync.pull")}</Btn>
            <Btn tone="primary" busy={busy === t("git.sync.push")} disabled={busy !== null || status.branch === null} onClick={() => { if (lease) setConfirmLease(true); else void push(); }}>
              {noUpstream ? t("git.sync.publish") : t("git.sync.push")}
            </Btn>
          </div>
          <label className="hv-git-check"><input type="checkbox" checked={rebase} onChange={(event) => setRebase(event.target.checked)} />{t("git.sync.rebase")}</label>
          <label className="hv-git-check"><input type="checkbox" checked={lease} onChange={(event) => setLease(event.target.checked)} />{t("git.sync.lease")}</label>
          <p className="hv-git-note">{t("git.sync.noPrompt")}</p>
        </div>
      ) : <ReadOnlyNote />}
      <ConfirmDialog
        open={confirmLease}
        onOpenChange={setConfirmLease}
        title={t("git.sync.leaseTitle")}
        description={t("git.sync.leaseBody", { branch: status.branch ?? "" })}
        confirmLabel={t("git.sync.push")}
        danger
        onConfirm={async () => { await push(); setConfirmLease(false); }}
        testId="git-lease-confirm"
      />
    </>
  );
}

function PullRequests({ path, status, canAct, version, busy, run }: Props) {
  const session = useHost();
  const { t } = useT();
  const report = useReport();
  const load = useGitQuery(path, "git.prs", {}, readGitPullRequests, version);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [base, setBase] = useState("");
  const [draft, setDraft] = useState(false);
  const missingGh = load.phase === "error" && load.failure.code === "git_tool_missing";
  return (
    <>
      <h3 className="hv-git-heading">{t("git.pr.title")}</h3>
      {missingGh ? <p className="hv-git-note" data-testid="git-no-gh">{failureText(t, load.failure)}</p> : (
        <Loaded load={load} testId="git-prs">
          {(prs) => prs.length === 0 ? <Empty message={t("git.pr.empty")} /> : (
            <ul className="hv-git-list" data-testid="git-pr-list">
              {prs.map((pr) => (
                <li key={pr.number} className="hv-git-item">
                  <span className="hv-git-item__main">
                    {pr.url ? <a href={pr.url} target="_blank" rel="noopener noreferrer">#{pr.number} {pr.title}</a> : `#${pr.number} ${pr.title}`}
                  </span>
                  <span className="hv-git-dir">{[pr.branch && `${pr.branch} → ${pr.base}`, pr.author, pr.draft ? t("git.pr.draft") : ""].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      )}
      {canAct && !missingGh && (
        <form className="hv-git-form" data-testid="git-pr-create" onSubmit={(event) => {
          event.preventDefault();
          if (title.trim() === "") return;
          void run("pr", () => gitCall(session, "git.prCreate", path, { title: title.trim(), body, base: base.trim() || undefined, draft }))
            .then((raw) => { report.ok(raw, t("git.pr.created")); setTitle(""); setBody(""); }, report.fail);
        }}>
          <h4 className="hv-git-subheading">{t("git.pr.new", { branch: status.branch ?? "" })}</h4>
          <label className="hv-git-label" htmlFor="hv-git-pr-title">{t("git.pr.titleLabel")}</label>
          <input id="hv-git-pr-title" className="hv-git-input" value={title} maxLength={256} onChange={(event) => setTitle(event.target.value)} />
          <label className="hv-git-label" htmlFor="hv-git-pr-body">{t("git.pr.body")}</label>
          <textarea id="hv-git-pr-body" className="hv-git-input" rows={4} value={body} onChange={(event) => setBody(event.target.value)} />
          <label className="hv-git-label" htmlFor="hv-git-pr-base">{t("git.pr.base")}</label>
          <input id="hv-git-pr-base" className="hv-git-input" value={base} placeholder="main" spellCheck={false} onChange={(event) => setBase(event.target.value)} />
          <label className="hv-git-check"><input type="checkbox" checked={draft} onChange={(event) => setDraft(event.target.checked)} />{t("git.pr.asDraft")}</label>
          <Btn type="submit" tone="primary" busy={busy === "pr"} disabled={busy !== null || title.trim() === "" || status.branch === null}>{t("git.pr.create")}</Btn>
        </form>
      )}
    </>
  );
}
