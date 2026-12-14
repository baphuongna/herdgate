"use client";

/*
 * Git > Stashes (ticket 20, Batch 2): push current edits to a stash (optional message + include untracked),
 * list saved stashes via `git.stashes`, apply / pop / drop (with ConfirmGate).
 * Base: button, checkbox, text-field; kit ConfirmGate.
 */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { TextField } from "@tavrix/components/text-field";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import { ageOf } from "@/lib/client/git";
import { useT } from "@/lib/i18n";
import { type GitStash, readGitStashes } from "@/lib/protocol/git";
import { useGitQuery } from "@/ui/git/useGit";
import { ActButton, ageText, type GitCtx, LoadGate } from "./git-common.tsx";

export function GitStashes({ ctx }: { ctx: GitCtx }) {
  const { t } = useT();
  const load = useGitQuery(ctx.path, "git.stashes", {}, readGitStashes, ctx.version);
  const [message, setMessage] = useState("");
  const [untracked, setUntracked] = useState(false);
  const [dropping, setDropping] = useState<GitStash | null>(null);

  const pushStash = async (): Promise<void> => {
    const ok = await ctx.act(
      "stash",
      "git.stashPush",
      { ...(message.trim() ? { message: message.trim() } : {}), untracked },
      t("git.stashes.saved"),
    );
    if (ok) setMessage("");
  };

  return (
    <div data-testid={TESTID.git.stashes} className="flex flex-col">
      <form
        className="flex flex-col gap-2 border-b border-(--aui-border) p-3"
        onSubmit={(event) => { event.preventDefault(); void pushStash(); }}
      >
        <TextField
          label={t("git.stashes.message")}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          data-testid={TESTID.git.stashMessage}
        />
        <Checkbox
          label={t("git.stashes.untracked")}
          checked={untracked}
          onChange={(event) => setUntracked(event.target.checked)}
        />
        <div>
          <Button type="submit" size="sm" disabled={!ctx.canAct || ctx.busy !== null} data-testid={TESTID.git.stashPush}>
            {t("git.stashes.save")}
          </Button>
        </div>
      </form>

      <LoadGate load={load}>
        {(stashes) => stashes.length === 0 ? (
          <p className="p-3 text-sm text-(--aui-muted)">{t("git.stashes.empty")}</p>
        ) : (
          <ul aria-label={t("git.stashes.title")} className="divide-y divide-(--aui-border)">
            {stashes.map((stash) => (
              <li
                key={stash.index}
                data-testid={TESTID.git.stashRow}
                data-key={String(stash.index)}
                className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
              >
                <span className="font-mono text-xs text-(--aui-muted)">{`stash@{${stash.index}}`}</span>
                <span className="min-w-0 flex-1 truncate">{stash.message || t("git.history.noSubject")}</span>
                {stash.at > 0 && (
                  <span className="text-xs tabular-nums text-(--aui-muted)">{ageText(t, ageOf(stash.at, Date.now()))}</span>
                )}
                <div className="flex items-center gap-1">
                  <ActButton
                    ctx={ctx}
                    label={t("git.stashes.apply")}
                    testId={TESTID.git.stashApply}
                    onPress={() => void ctx.act(`apply-${stash.index}`, "git.stashApply", { index: stash.index }, t("git.stashes.applied"))}
                  />
                  <ActButton
                    ctx={ctx}
                    label={t("git.stashes.pop")}
                    testId={TESTID.git.stashPop}
                    onPress={() => void ctx.act(`pop-${stash.index}`, "git.stashPop", { index: stash.index }, t("git.stashes.popped"))}
                  />
                  <ActButton
                    ctx={ctx}
                    variant="ghost"
                    label={t("git.stashes.drop")}
                    testId={TESTID.git.stashDrop}
                    onPress={() => setDropping(stash)}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </LoadGate>

      <ConfirmGate
        open={dropping !== null}
        onOpenChange={(open) => { if (!open) setDropping(null); }}
        title={t("git.stashes.dropTitle", { index: dropping?.index ?? 0 })}
        description={t("git.stashes.dropBody")}
        confirmLabel={t("git.stashes.drop")}
        danger
        onConfirm={async () => {
          if (!dropping) return;
          await ctx.act(`drop-${dropping.index}`, "git.stashDrop", { index: dropping.index }, t("git.stashes.dropped"));
          setDropping(null);
        }}
      />
    </div>
  );
}
