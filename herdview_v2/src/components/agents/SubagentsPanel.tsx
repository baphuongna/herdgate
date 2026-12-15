"use client";

/*
 * Subagent tree (job 10): parent pane -> flow -> worker, each with its status word, its phase line and its checks.
 * Layout borrowed from the base `agent-tree` (T3: a rooted tree with a status per node). Hand-built, and why: the
 * base `agent-tree` hard-codes its status words in English ("Needs you", "Ready"...) and takes no labels, while the
 * protocol's words are `agents5.status.*` / `agents5.phase.*`; the tree LOGIC (`buildSubagentTrees`) is ours already.
 * D14: the read is polled every 5 s while visible (`useSubagents`); "unavailable" (no plugin on this host) is its own
 * state, not an error, and an offline host never draws a cached tree as current.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { Empty, ListSkeleton } from "./ListSkeleton.tsx";
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { requestLine } from "@/lib/client/request-words";
import { buildSubagentTrees, subagentCounts, workerOfNode, type SubagentNode } from "@/lib/client/subagents";
import { useHost, useSession } from "@/lib/client/hosts";
import { useT, useLang, type MessageKey } from "@/lib/i18n";
import { useSubagents } from "@/ui/agents/useSubagents";
import { SubagentDetail } from "./SubagentDetail.tsx";

/** A node's left padding: a base plus one step per tree level. */
const NODE_BASE_INDENT_PX = 8;
const NODE_LEVEL_INDENT_PX = 16;

const TONE = { queued: "neutral", running: "info", waiting: "warning", done: "success", failed: "danger", stopped: "neutral" } as const;

function Node({ node, depth, selected, onPick }: { node: SubagentNode; depth: number; selected: string | null; onPick: (id: string) => void }) {
  const { t } = useT();
  const isWorker = !node.id.startsWith("parent:") && !node.id.startsWith("flow:");
  return (
    <li className="list-none">
      <button
        type="button"
        disabled={!isWorker}
        onClick={() => onPick(node.id)}
        data-testid={isWorker ? TESTID.agents.subRow : undefined}
        data-key={node.id}
        data-health={node.status}
        aria-current={selected === node.id || undefined}
        style={{ paddingLeft: `${depth * NODE_LEVEL_INDENT_PX + NODE_BASE_INDENT_PX}px` }}
        className={`flex w-full items-center gap-2 rounded-md py-1.5 pr-2 text-left text-sm text-(--aui-text) ${selected === node.id ? "bg-(--aui-subtle)" : "bg-transparent"}`}
      >
        <Badge tone={TONE[node.status]} dot>{t(`agents5.status.${node.status}` as MessageKey)}</Badge>
        <span className="truncate font-medium">{node.name}</span>
        {node.task && <span className="truncate text-xs text-(--aui-muted)">{node.task}</span>}
        {node.checks && <span className="ml-auto text-xs tabular-nums text-(--aui-muted)">{node.checks.pass}/{node.checks.total}</span>}
      </button>
      {node.children.length > 0 && (
        <ul className="m-0 p-0">{node.children.map((child) => <Node key={child.id} node={child} depth={depth + 1} selected={selected} onPick={onPick} />)}</ul>
      )}
    </li>
  );
}

export function SubagentsPanel() {
  const { t } = useT();
  const lang = useLang();
  const session = useSession();
  const host = useHost();
  const online = session.status === "online";
  const canAct = online && session.hello?.scope === "act";
  const { load, refresh, act } = useSubagents(online);
  const [selected, setSelected] = useState<string | null>(null);
  const workers = load.phase === "ready" ? load.list.workers : [];
  const trees = useMemo(() => buildSubagentTrees(workers, {
    parent: (pane) => t("agents5.parent", { pane }),
    role: (role) => t(`agents5.role.${role}` as MessageKey),
    mode: (mode) => t(`agents5.mode.${mode}` as MessageKey),
    task: (worker) => requestLine(t, worker, null, Date.now(), lang),
  }, (paneId) => paneId?.slice(0, 8) ?? t("agents5.parentGone")), [workers, t, lang]);
  void host;

  if (load.phase === "loading") return <ListSkeleton />;
  if (load.phase === "unavailable") return <Empty title={t("agents5.unavailable")} hint={t("agents5.unavailableText")} />;
  if (load.phase === "error") {
    return (
      <div role="alert" className="flex items-center gap-2 text-sm text-(--aui-danger)">
        {t("agents5.error")}: {load.message}
        <Button size="sm" variant="secondary" onClick={() => void refresh()}>{t("agents5.retry")}</Button>
      </div>
    );
  }
  if (workers.length === 0) return <Empty title={t("agents5.empty")} hint={t("agents5.emptyText")} />;

  const counts = subagentCounts(workers);
  const picked = selected === null ? undefined : workerOfNode(selected, workers);
  return (
    <section className="flex flex-col gap-3" data-testid={TESTID.agents.subagents} aria-label={t("agents5.title")}>
      <p className="m-0 text-xs text-(--aui-muted)">{t("agents5.summary", { total: counts.total, running: counts.running, waiting: counts.waiting, failed: counts.failed })}</p>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <ul className="m-0 p-0">{trees.map((tree) => <Node key={tree.root.id} node={tree.root} depth={0} selected={selected} onPick={setSelected} />)}</ul>
        {picked && <SubagentDetail worker={picked} workerIds={workers.map((worker) => worker.id)} canAct={canAct} act={act} onClose={() => setSelected(null)} />}
      </div>
    </section>
  );
}
