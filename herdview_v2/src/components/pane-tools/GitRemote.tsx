"use client";

/*
 * Git > Remote (ticket 09, job 6). Layout borrowed from the base `sync-status` + `pull-request-form` screens (T3, read, not
 * imported): where the branch stands against its upstream, fetch / pull / push, the open pull requests and a form for a new
 * one. Dropped: merge UI. Built from T2: base button, checkbox, text-field, text-area; kit ConfirmGate.
 * A force push with lease asks twice: a first dialog says what it overwrites, a second one asks to type the branch name.
 * Every failure is toasted with its cause (`gitFailureText`): a missing `gh` says so, a refused push says what git said.
 */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { TextArea } from "@tavrix/components/text-area";
import { TextField } from "@tavrix/components/text-field";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { type GitRemote as GitRemoteInfo, type GitStatus, readGitPullRequests, readGitRemotes, readGitStatus } from "@/lib/protocol/git";
import { type GitLoad, useGitQuery } from "@/ui/git/useGit";
import { ActButton, type GitCtx, LoadGate } from "./git-common.tsx";

/** Push options and the two-step force-push gate. They live above LoadGate so a re-read never resets them. */
function useSyncOptions() {
  const [rebase, setRebase] = useState(false);
  const [lease, setLease] = useState(false);
  const [gate, setGate] = useState<"none" | "first" | "second">("none");
  return { rebase, setRebase, lease, setLease, gate, setGate };
}

type SyncOptions = ReturnType<typeof useSyncOptions>;

interface SyncSectionProps {
  ctx: GitCtx;
  data: GitStatus;
  remotes: GitLoad<GitRemoteInfo[]>;
  options: SyncOptions;
}

function SyncSection({ ctx, data, remotes, options }: SyncSectionProps) {
  const { t } = useT();
  const { rebase, setRebase, lease, setLease, gate, setGate } = options;
  const branch = data.branch;
  const line = branch === null ? t("git.sync.detached")
    : data.upstream ? t("git.sync.tracking", { upstream: data.upstream, ahead: data.ahead, behind: data.behind })
      : t("git.sync.noUpstream", { branch });
  const push = (forceWithLease: boolean): void => void ctx.act("push", "git.push", { setUpstream: data.upstream === null, forceWithLease });
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">{t("git.sync.title")}</h3>
      <p data-testid={TESTID.git.syncLine} className="text-sm">{line}</p>
      <LoadGate load={remotes}>
        {(list) => list.length === 0
          ? <p className="text-sm text-(--aui-muted)">{t("git.sync.noRemotes")}</p>
          : <ul className="text-xs text-(--aui-muted)">{list.map((remote) => <li key={remote.name}>{remote.name} · {remote.url}</li>)}</ul>}
      </LoadGate>
      <div className="flex flex-wrap items-center gap-2">
        <ActButton ctx={ctx} label={t("git.sync.fetch")} testId={TESTID.git.fetch} onPress={() => void ctx.act("fetch", "git.fetch", {})} />
        <ActButton ctx={ctx} label={t("git.sync.pull")} testId={TESTID.git.pull} disabled={branch === null} onPress={() => void ctx.act("pull", "git.pull", { rebase })} />
        <ActButton ctx={ctx} label={data.upstream ? t("git.sync.push") : t("git.sync.publish")} testId={TESTID.git.push} disabled={branch === null}
          onPress={() => (lease ? setGate("first") : push(false))} variant="primary" />
      </div>
      <Checkbox label={t("git.sync.rebase")} checked={rebase} onChange={(event) => setRebase(event.target.checked)} />
      <Checkbox label={t("git.sync.lease")} checked={lease} onChange={(event) => setLease(event.target.checked)} data-testid={TESTID.git.lease} />
      <p className="text-xs text-(--aui-muted)">{t("git.sync.noPrompt")}</p>
      <ConfirmGate open={gate === "first"} onOpenChange={(open) => { if (!open) setGate((now) => (now === "first" ? "none" : now)); }}
        title={t("git.sync.leaseTitle")} description={t("git.sync.leaseBody", { branch: branch ?? "" })} confirmLabel={t("git.sync.push")} danger
        onConfirm={() => setGate("second")} />
      <ConfirmGate open={gate === "second"} onOpenChange={(open) => { if (!open) setGate("none"); }}
        title={t("git.sync.leaseTitle")} description={t("git.sync.leaseBody", { branch: branch ?? "" })} confirmLabel={t("git.sync.push")} danger typedIntent={branch ?? "push"}
        onConfirm={() => { push(true); setGate("none"); }} />
    </section>
  );
}

/** The new pull request form; its fields live above LoadGate like the other drafts. */
function useNewPrDraft() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [base, setBase] = useState("");
  const [draft, setDraft] = useState(false);
  return { title, setTitle, body, setBody, base, setBase, draft, setDraft };
}

type NewPrDraft = ReturnType<typeof useNewPrDraft>;

function NewPrForm({ ctx, form }: { ctx: GitCtx; form: NewPrDraft }) {
  const { t } = useT();
  const { title, setTitle, body, setBody, base, setBase, draft, setDraft } = form;
  const submit = (): void => {
    if (title.trim() === "") return;
    void ctx.act("pr", "git.prCreate", { title: title.trim(), body, base: base.trim(), draft }, t("git.pr.created")).then((ok) => { if (ok) { setTitle(""); setBody(""); } });
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <TextField label={t("git.pr.titleLabel")} value={title} onChange={(event) => setTitle(event.target.value)} data-testid={TESTID.git.prTitle} />
      <TextArea label={t("git.pr.body")} minRows={2} value={body} onChange={(event) => setBody(event.target.value)} />
      <TextField label={t("git.pr.base")} value={base} onChange={(event) => setBase(event.target.value)} />
      <Checkbox label={t("git.pr.asDraft")} checked={draft} onChange={(event) => setDraft(event.target.checked)} />
      <div><Button type="submit" size="sm" disabled={!ctx.canAct || ctx.busy !== null || title.trim() === ""} data-testid={TESTID.git.prCreate}>{t("git.pr.create")}</Button></div>
    </form>
  );
}

export function GitRemote({ ctx }: { ctx: GitCtx }) {
  const { t } = useT();
  const status = useGitQuery(ctx.path, "git.status", {}, readGitStatus, ctx.version);
  const remotes = useGitQuery(ctx.path, "git.remotes", {}, readGitRemotes, ctx.version);
  const prs = useGitQuery(ctx.path, "git.prs", {}, readGitPullRequests, ctx.version);
  const options = useSyncOptions();
  const form = useNewPrDraft();

  return (
    <div data-testid={TESTID.git.remote} className="flex flex-col gap-4 p-3">
      <LoadGate load={status}>
        {(data) => <SyncSection ctx={ctx} data={data} remotes={remotes} options={options} />}
      </LoadGate>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">{t("git.pr.title")}</h3>
        <LoadGate load={prs}>
          {(list) => list.length === 0
            ? <p className="text-sm text-(--aui-muted)">{t("git.pr.empty")}</p>
            : <ul data-testid={TESTID.git.prList} className="divide-y divide-(--aui-border) text-sm">{list.map((pr) => (
              <li key={pr.number} data-testid={TESTID.git.prRow} data-key={String(pr.number)} data-kind="pr" data-health={pr.state} className="flex flex-wrap items-center gap-2 py-1.5">
                <span className="min-w-0 flex-1 truncate">
                  #{pr.number} {pr.title}{pr.draft ? ` (${t("git.pr.draft")})` : ""} · {pr.branch}
                </span>
                {pr.url && /^https?:\/\//i.test(pr.url) ? (
                  <a href={pr.url} target="_blank" rel="noopener noreferrer" className="text-xs text-(--aui-accent) underline underline-offset-2">
                    {t("git.pr.open")}
                  </a>
                ) : null}
              </li>
            ))}</ul>}
        </LoadGate>
        <NewPrForm ctx={ctx} form={form} />
      </section>
    </div>
  );
}
