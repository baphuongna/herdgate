"use client";

/*
 * Thread, the third pane mode of a team member (ticket 07, sketch B): the messages to and from this member (or its
 * whole team) and its finished turns, newest last. A member's text is DATA (T12): drawn as plain text in a mono
 * box, never markdown, never HTML; a line that starts with `/` is struck through and marked as neutralised; words
 * that claim an authority the member does not have are marked "no effect". The owner's composer under it sends
 * `inform` (or `steer`) through herdgate as the owner — the plugin, not this page, decides that it is the owner.
 * Mounted over the terminal like the Chat view, so the terminal never remounts.
 */
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextArea } from "@tavrix/components/text-area";
import { useEffect, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { LabelChip } from "@/components/shell/TeamChips";
import type { HostSession } from "@/lib/client/hosts";
import { ageOf, claimsAuthority, dataLines } from "@/lib/client/teams-model";
import type { TeamMember, ThreadEntry } from "@/lib/protocol/teams";
import { MAX_TEAM_TEXT } from "@/lib/protocol/teams";
import { useT } from "@/lib/i18n";
import { EmptyState, Skeleton } from "@/screens/app-shell";
import { teamAct, useTeamThread } from "@/ui/teams/useTeams";

type Scope = "member" | "team";
type SendKind = "inform" | "steer";

function DataBody({ body }: { readonly body: string }) {
  const { t } = useT();
  const lines = dataLines(body);
  const slash = lines.some((line) => line.slash);
  const claim = claimsAuthority(body);
  return (
    <>
      <pre className="m-0 overflow-x-auto whitespace-pre-wrap break-words rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-subtle) px-2.5 py-2 font-mono text-(length:--aui-text-12) leading-relaxed text-(--aui-text)">
        {lines.map((line, index) => (
          <span key={index} className="block">
            {line.slash ? (
              <>
                <s data-testid={TESTID.teams.threadSlash} className="text-(--aui-danger)">/</s>
                {line.text}
              </>
            ) : line.text || " "}
          </span>
        ))}
      </pre>
      {(slash || claim) && (
        <div className="flex flex-wrap gap-1.5 text-(length:--aui-text-11)">
          {slash && <span className="rounded-(--aui-radius-sm) bg-(--aui-danger-soft) px-1.5 py-0.5 text-(--aui-danger)">{t("teams.slashNeutralised")}</span>}
          {claim && <span data-testid={TESTID.teams.threadClaim} className="rounded-(--aui-radius-sm) bg-(--aui-warning-soft) px-1.5 py-0.5 text-(--aui-warning)">{t("teams.claimNoEffect")}</span>}
        </div>
      )}
    </>
  );
}

function Entry({ entry, now }: { readonly entry: ThreadEntry; readonly now: number }) {
  const { t } = useT();
  const age = ageOf(entry.at, now);
  if (entry.kind === "turn") {
    return (
      <li data-testid={TESTID.teams.threadEntry} data-kind="turn" className="flex items-center gap-2 px-1 font-mono text-(length:--aui-text-11) text-(--aui-muted)">
        <span>{t("teams.turnEnded", { member: entry.member, seq: entry.seq ?? "?" })}</span>
        {entry.label ? <LabelChip label={entry.label} /> : <span>{entry.state}</span>}
        {age && <span className="ml-auto">{age}</span>}
      </li>
    );
  }
  const envelope = [`${entry.from} → ${entry.to}`, entry.msgKind, entry.msgId.slice(0, 6), `hop ${entry.hop}`, age, entry.state].filter(Boolean).join(" · ");
  return (
    <li data-testid={TESTID.teams.threadEntry} data-kind="msg" className="flex flex-col gap-1.5 rounded-(--aui-radius) border border-(--aui-border) bg-(--aui-surface) p-2.5">
      <div className="flex min-w-0 items-center gap-2 font-mono text-(length:--aui-text-11) text-(--aui-muted)">
        <span className="min-w-0 truncate">{envelope}</span>
        {entry.label ? <LabelChip label={entry.label} /> : null}
      </div>
      <DataBody body={entry.body} />
    </li>
  );
}

export function TeamThreadView({ host, member, canAct }: { readonly host: HostSession; readonly member: TeamMember; readonly canAct: boolean }) {
  const { t } = useT();
  const [scope, setScope] = useState<Scope>("member");
  const [kind, setKind] = useState<SendKind>("inform");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const { thread, error, refresh } = useTeamThread(host, scope === "member" ? { member: member.member } : { team: member.team });
  const end = useRef<HTMLDivElement>(null);
  const now = Date.now();
  const count = thread?.entries.length ?? 0;
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [count]);

  const send = async (): Promise<void> => {
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const result = await teamAct(host, { action: kind, to: member.member, text });
      if (result.ok) { setDraft(""); refresh(); toast({ tone: "ok", message: t("teams.sent", { kind, name: member.name }) }); }
      else toast({ tone: "danger", message: result.output || t("teams.refused") });
    } catch (failure) {
      toast({ tone: "danger", message: failure instanceof Error ? failure.message : String(failure) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid={TESTID.teams.thread} className="absolute inset-0 z-10 flex min-h-0 flex-col bg-(--aui-page) text-(--aui-text)">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-(--aui-border) px-3 py-1.5">
        <div data-testid={TESTID.teams.threadScope}>
          <SegmentedControl<Scope>
            aria-label={t("teams.viewThread")}
            size="sm"
            value={scope}
            onChange={setScope}
            options={[
              { value: "member", label: t("teams.scopeMember") },
              { value: "team", label: t("teams.scopeTeam", { team: member.team }) },
            ]}
          />
        </div>
        <span className="ml-auto text-(length:--aui-text-11) text-(--aui-muted)">{t("teams.asData")}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {thread === null && error === null ? (
          <div className="flex flex-col gap-2"><Skeleton width="100%" height={72} /><Skeleton width="100%" height={72} /></div>
        ) : error !== null && thread === null ? (
          <EmptyState title={t("teams.threadUnavailable")} text={error} />
        ) : count === 0 ? (
          <EmptyState title={t("teams.threadEmpty")} />
        ) : (
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {thread!.entries.map((entry) => <Entry key={entry.kind === "msg" ? entry.msgId : entry.id} entry={entry} now={now} />)}
          </ol>
        )}
        <div ref={end} />
      </div>
      {canAct && (
        <form
          data-testid={TESTID.teams.composer}
          className="flex shrink-0 flex-col gap-1.5 border-t border-(--aui-border) bg-(--aui-surface) p-2.5"
          onSubmit={(event) => { event.preventDefault(); void send(); }}
        >
          <div className="flex items-center gap-2">
            <div data-testid={TESTID.teams.composerKind}>
              <SegmentedControl<SendKind>
                aria-label={t("teams.sendAs")}
                size="sm"
                value={kind}
                onChange={setKind}
                options={[{ value: "inform", label: "inform" }, { value: "steer", label: "steer" }]}
              />
            </div>
            <span className="min-w-0 truncate text-(length:--aui-text-11) text-(--aui-muted)">{t("teams.composerHint")}</span>
          </div>
          <div className="flex items-end gap-2">
            <TextArea
              aria-label={t("teams.composerPlaceholder", { kind, name: member.name })}
              placeholder={t("teams.composerPlaceholder", { kind, name: member.name })}
              minRows={1}
              maxRows={6}
              maxLength={MAX_TEAM_TEXT}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onSubmitShortcut={() => void send()}
              data-testid={TESTID.teams.composerInput}
              className="min-w-0 flex-1"
            />
            <Button type="submit" size="md" variant="primary" disabled={busy || draft.trim() === ""} data-testid={TESTID.teams.composerSend} className="pointer-coarse:min-h-11">
              {t("composer.send")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
