/*
 * Kit recipe 23 — CommitList: the commit rows of Git › History on the kit's row (blueprint §6.1 #1), with the
 * reading order learned from Tavrix's `commit-trail` (2026-12-10 rebuild, W2; 01-learn.md §2 "Chat / agent").
 * That item is demo-only upstream (its component is internal, the bundle exports `*Demo`), so its shape is copied
 * here and its code is not imported:
 *   • the subject leads, alone on its line and uncut (ellipsis, the whole text in `title`, `<bdi>` so a Vietnamese
 *     or mixed-language message keeps its direction);
 *   • the second reading: the author, with a mark whose colour is hashed from the name (two people are two colours
 *     at a glance; an agent author gets the bot mark instead of initials — said by the caller, never guessed from
 *     a name), then the age in the shell's own words and the short hash in mono;
 *   • then the chips: the refs (the branch `HEAD` is on is filled, other branches, tags) and a kind pill read off
 *     the conventional prefix (`feat:` → Feature, a version bump → Release, "Merge …" → Merge; no prefix → no pill;
 *     an unknown prefix such as `herdview:` is shown as written, neutral);
 *   • a listbox whose rows are buttons: Arrow keys move between rows, the open commit is `aria-selected`.
 * Free bases: `button` (ghost) and `badge`. No domain logic: the shell says how old "old" is and which author is
 * an agent; this file only lays the facts out.
 */
import type { CSSProperties, KeyboardEvent } from "react";
import { Bot, Tag } from "lucide-react";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Badge, type BadgeTone } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { useT, type MessageKey } from "@/lib/i18n";

export type CommitKind = "feat" | "fix" | "refactor" | "perf" | "docs" | "test" | "chore" | "release" | "merge" | "revert" | "style" | "ci";

const KIND_KEY: Record<CommitKind, MessageKey> = {
  feat: "kit.commit.kind.feat",
  fix: "kit.commit.kind.fix",
  refactor: "kit.commit.kind.refactor",
  perf: "kit.commit.kind.perf",
  docs: "kit.commit.kind.docs",
  test: "kit.commit.kind.test",
  chore: "kit.commit.kind.chore",
  release: "kit.commit.kind.release",
  merge: "kit.commit.kind.merge",
  revert: "kit.commit.kind.revert",
  style: "kit.commit.kind.style",
  ci: "kit.commit.kind.ci",
};

const KIND_TONE: Record<CommitKind, BadgeTone> = {
  feat: "info",
  fix: "success",
  release: "warning",
  revert: "danger",
  refactor: "neutral",
  perf: "neutral",
  docs: "neutral",
  test: "neutral",
  chore: "neutral",
  merge: "neutral",
  style: "neutral",
  ci: "neutral",
};

const PREFIX: Record<string, CommitKind> = {
  feat: "feat", feature: "feat", fix: "fix", refactor: "refactor", perf: "perf", docs: "docs", test: "test", tests: "test",
  chore: "chore", release: "release", merge: "merge", revert: "revert", style: "style", ci: "ci", build: "ci",
};

export interface CommitItem {
  hash: string;
  subject: string;
  author: string;
  /** True when the shell knows the author is an agent: the row shows the bot mark, not initials. */
  agent?: boolean;
  /** Epoch seconds. */
  at: number;
  /** As git prints them: `HEAD -> main`, `origin/main`, `tag: v1.0.0`. */
  refs: string[];
}

export interface CommitListProps {
  items: CommitItem[];
  /** The open commit's hash: its row is selected and is the list's tab stop. */
  selected: string;
  onPick: (hash: string) => void;
  /** The shell's words for an age — "3 hours ago" — in the reader's language. */
  age: (at: number) => string;
  ariaLabel: string;
  testId?: string;
}

/** The kind read off a subject: a conventional prefix (`fix(scope)!:`), "Merge …", "Revert …" or "release 1.2.3". */
export function commitKind(subject: string): CommitKind | null {
  const text = subject.trim();
  const prefix = /^([A-Za-z]+)(?:\([^)]*\))?!?:/.exec(text);
  if (prefix) return PREFIX[prefix[1]!.toLowerCase()] ?? null;
  if (/^merge\b/i.test(text)) return "merge";
  if (/^revert\b/i.test(text)) return "revert";
  if (/^release\s+v?\d/i.test(text)) return "release";
  return null;
}

/** The prefix text when it names a scope the kit does not know (`herdview:`, `o9-4:`): shown as is, neutral. */
export function commitScope(subject: string): string | null {
  const prefix = /^([A-Za-z][\w-]*)(?:\([^)]*\))?!?:/.exec(subject.trim());
  return prefix && !(prefix[1]!.toLowerCase() in PREFIX) ? prefix[1]! : null;
}

/** A hue (0–359) that depends on the name alone: the same author is the same colour on every row. */
export function authorHue(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return hash % 360;
}

/** Up to two initials of a name — "Bom" → "B", "hv-s7a worker" → "HW"; nothing for an empty name. */
export function authorInitials(name: string): string {
  return Array.from(name.trim().split(/\s+/).filter(Boolean).slice(0, 2), (word) => word[0]!.toUpperCase()).join("");
}

export interface CommitRefs {
  /** The branch `HEAD` points at; `HEAD` alone when detached. */
  current: string | null;
  /** Other branches (local or `remote/branch`), in git's order. */
  branches: string[];
  /** Tag names without the `tag: ` prefix. */
  tags: string[];
}

/** Splits git's `--decorate` refs into the branch HEAD is on, the other branches and the tags. */
export function splitRefs(refs: readonly string[]): CommitRefs {
  const out: CommitRefs = { current: null, branches: [], tags: [] };
  for (const ref of refs) {
    if (ref.startsWith("tag: ")) out.tags.push(ref.slice(5));
    else if (ref.startsWith("HEAD -> ")) out.current = ref.slice(8);
    else if (ref === "HEAD") out.current ??= "HEAD";
    else out.branches.push(ref);
  }
  return out;
}

export function CommitList({ items, selected, onPick, age, ariaLabel, testId = "commit-list" }: CommitListProps) {
  const { t } = useT();
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'));
    const index = rows.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (event.key === "ArrowDown") next = Math.min(rows.length - 1, index + 1);
    else if (event.key === "ArrowUp") next = Math.max(0, index - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = rows.length - 1;
    if (next < 0 || index < 0) return;
    event.preventDefault();
    rows[next]?.focus();
  };
  return (
    <div className="hv-cmt" role="listbox" aria-label={ariaLabel} data-testid={testId} onKeyDown={onKeyDown}>
      {items.map((item) => (
        <CommitRow key={item.hash} item={item} selected={item.hash === selected} onPick={onPick} age={age(item.at)} />
      ))}
    </div>
  );
}

function CommitRow({ item, selected, onPick, age }: { item: CommitItem; selected: boolean; onPick: (hash: string) => void; age: string }) {
  const { t } = useT();
  const kind = commitKind(item.subject);
  const scope = kind ? null : commitScope(item.subject);
  const refs = splitRefs(item.refs);
  const initials = authorInitials(item.author);
  return (
    <Button
      variant="ghost"
      size="sm"
      className="hv-cmt__row"
      role="option"
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      title={item.subject}
      data-hash={item.hash}
      data-agent={item.agent ? "" : undefined}
      onClick={() => onPick(item.hash)}
    >
      <span className="hv-cmt__line">
        {item.agent ? (
          <span className="hv-cmt__mark" data-agent="" aria-hidden="true"><Bot size={11} /></span>
        ) : (
          <span className="hv-cmt__mark" aria-hidden="true" style={{ "--hv-cmt-hue": authorHue(item.author) } as CSSProperties}>{initials || "?"}</span>
        )}
        <bdi className="hv-cmt__subject">{item.subject}</bdi>
      </span>
      <span className="hv-cmt__line hv-cmt__line--meta">
        <span className="hv-cmt__author">{item.author || "—"}</span>
        <span aria-hidden="true">·</span>
        <span>{age}</span>
        <code className="hv-cmt__hash">{item.hash.slice(0, 7)}</code>
        {refs.current ? <Badge className="hv-cmt__ref" tone="info" data-current="">{refs.current}</Badge> : null}
        {refs.branches.map((ref) => <Badge className="hv-cmt__ref" key={ref}>{ref}</Badge>)}
        {refs.tags.map((tag) => (
          <Badge className="hv-cmt__ref" key={tag} icon={<Tag size={11} />} aria-label={t("kit.commit.tag", { name: tag })} title={t("kit.commit.tag", { name: tag })}>{tag}</Badge>
        ))}
        {kind ? <Badge className="hv-cmt__kind" tone={KIND_TONE[kind]} data-kind={kind}>{t(KIND_KEY[kind])}</Badge> : null}
        {scope ? <Badge className="hv-cmt__kind" tone="neutral" data-kind="scope">{scope}</Badge> : null}
      </span>
    </Button>
  );
}
