/*
 * The chat transcript's rows for a display level (learn-04, from Paseo's Chat display: Full / Collapse tool calls /
 * Collapse turns). Read and re-worded, nothing copied. The model is pure (`lib/client/chat-display.ts`); this file
 * only draws what it projects.
 */
import { Badge } from "@tavrix/components/badge";
import { Component, useMemo, useState, type ReactNode, type RefObject } from "react";
import { AgentMark } from "@/components/shell/AgentMark";
import { TOOL_ROW_CLASS, TranscriptImages, ToolRow, MessageBubble, type LoadImage } from "@/components/workbench/ChatTranscript";
import type { OpenFileAt } from "@/ui/chat/prose-blocks";
import { groupTurns, groupsTools, projectTurns, turnFailed, turnSummaryText, type ChatDisplay, type Turn } from "@/lib/client/chat-display";
import { useT } from "@/lib/i18n";
import type { TranscriptEntry, TranscriptToolBody } from "@/lib/protocol/transcript-read";
import { Icon, ArrowDown01Icon, ArrowRight01Icon, Tick02Icon } from "@/screens/app-shell";
import { TESTID } from "../../../scripts/testids.ts";

const CARD_CLASS = "overflow-hidden rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface)";

/** An ended turn under Collapse turns — one row on the tool rail: "{n} tools · {duration}", an error badge when its last call failed. */
function TurnSummary({ turn, open, onToggle }: { turn: Turn; open: boolean; onToggle: () => void }) {
  const { t } = useT();
  const failed = turnFailed(turn);
  return (
    <div className={CARD_CLASS}>
      <button type="button" aria-expanded={open} data-testid={TESTID.workbench.turnSummary} onClick={onToggle} className={`${TOOL_ROW_CLASS} hover:bg-(--aui-subtle)`}>
        <Icon icon={open ? ArrowDown01Icon : ArrowRight01Icon} size={14} />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-medium text-(--aui-ink)">{turnSummaryText(turn, (n) => t(n === 1 ? "chat.turnTool" : "chat.turnTools", { n }))}</span>
        </span>
        {failed ? <Badge size="sm" tone="danger">{t("chat.turnFailed")}</Badge> : <span className="shrink-0 text-(--aui-success)" aria-hidden="true"><Icon icon={Tick02Icon} size={14} /></span>}
      </button>
    </div>
  );
}

type Snapshot = { key: string; turn: string; top: number } | null;

/**
 * Keeps the reader's place across a fold (Paseo's disclosure keeps the clicked row where it was; here a fold can also
 * arrive from the poll: the live turn ends while the reader is inside it). The snapshot is taken before React touches
 * the DOM, so it is the reader's own position, not the one the previous change left; after the commit the first visible
 * row is measured again and any move is given back to the scroller. Rows carry `data-row-key` (stable id) and
 * `data-turn`; a row that folded away is found again through its turn — the summary that replaced it. Only a change of
 * `fold` (the level, the open set, the live turn) takes a snapshot: a prepended page is the scroller's own business
 * (learn-06 moves it by the page's height) and must not be moved twice. The rows are the column's own children — this
 * component adds no element (the default level's DOM is the one before this setting existed, L4).
 */
export class AnchoredRows extends Component<{ rows: ReactNode; fold: string; scrollRef?: RefObject<HTMLDivElement | null> }> {
  private rows(): HTMLElement[] {
    return [...(this.props.scrollRef?.current?.querySelectorAll<HTMLElement>("[data-row-key]") ?? [])];
  }
  private measure(): Snapshot {
    const scroller = this.props.scrollRef?.current;
    if (!scroller) return null;
    const edge = scroller.getBoundingClientRect().top;
    const first = this.rows().find((el) => el.getBoundingClientRect().bottom > edge);
    return first ? { key: first.dataset.rowKey ?? "", turn: first.dataset.turn ?? "", top: first.getBoundingClientRect().top } : null;
  }
  override getSnapshotBeforeUpdate(prev: { fold: string }): Snapshot {
    return prev.fold === this.props.fold ? null : this.measure();
  }
  override componentDidUpdate(_prev: unknown, _state: unknown, before: Snapshot): void {
    const scroller = this.props.scrollRef?.current;
    if (!scroller || !before) return;
    const elements = this.rows();
    const after = elements.find((el) => el.dataset.rowKey === before.key) ?? elements.find((el) => el.dataset.turn === before.turn);
    if (!after) return;
    const delta = after.getBoundingClientRect().top - before.top;
    if (delta !== 0) scroller.scrollTop += delta;
  }
  override render(): ReactNode {
    return <>{this.props.rows}</>;
  }
}

/**
 * Draws the entries for a display level. Full / Collapse tool calls is today's DOM: under Collapse tool calls (the
 * default) consecutive calls share one card (a row each); under Full every call is its own card; user and assistant
 * lines stand alone; keys are ids (byte offsets), stable across the 4 s polls and when earlier pages are prepended
 * (learn-06). Collapse turns draws a summary row per ended turn; the live one, the ones the reader opened and the ones
 * with a tool row open stay flat.
 */
export function TranscriptList({ entries, seed, program, loadBody, loadImage, display = "collapse-tools", openTurns, onToggleTurn, scrollRef, root, working = false, onOpenFile }: {
  entries: readonly TranscriptEntry[];
  seed: string;
  program: string | null;
  loadBody: (id: string) => Promise<TranscriptToolBody | null>;
  loadImage: LoadImage;
  display?: ChatDisplay;
  /** Turns the reader opened (Collapse turns). */
  openTurns?: ReadonlySet<string>;
  onToggleTurn?: (id: string) => void;
  /** The scroller, for the place-keeping across a fold. */
  scrollRef?: RefObject<HTMLDivElement | null>;
  /** The pane's root: a file reference in the agent's words opens there (learn-orca-paseo-3 ticket 01). */
  root?: string;
  /** The agent is writing: its last text is stabilized (open fences and spans closed for the reader). */
  working?: boolean;
  onOpenFile?: OpenFileAt;
}) {
  const turns = useMemo(() => groupTurns(entries), [entries]);
  // a turn with an open tool row stays open too (learn-04 rule)
  const [openTools, setOpenTools] = useState<ReadonlySet<string>>(() => new Set());
  const openSet = useMemo(() => {
    const ids = new Set(openTurns);
    for (const turn of turns) if (turn.tools.some((tool) => openTools.has(tool.id))) ids.add(turn.id);
    return ids;
  }, [openTurns, openTools, turns]);
  const model = useMemo(() => projectTurns(turns, display, openSet), [turns, display, openSet]);
  const cards = groupsTools(display);
  const last = turns[turns.length - 1];
  // the text the agent is still writing: the last assistant line while the pane works
  const liveEntry = working ? [...entries].reverse().find((e) => e.kind === "assistant") : undefined;
  const fold = `${display}|${[...openSet].sort().join(",")}|${last?.id ?? ""}|${last?.live ?? false}`;
  const setToolOpen = (id: string, next: boolean) => setOpenTools((current) => { const set = new Set(current); if (next) set.add(id); else set.delete(id); return set; });

  const turnOfEntry = new Map<string, string>();
  for (const turn of turns) for (const entry of turn.entries) turnOfEntry.set(entry.id, turn.id);
  const rows: ReactNode[] = [];
  let tools: Extract<TranscriptEntry, { kind: "tool" }>[] = [];
  let toolTurn = "";
  const flush = () => {
    if (tools.length === 0) return;
    const key = `tools-${tools[0]!.id}`; // the card's key is its first call's id, not its index in the list
    rows.push(
      <div key={key} data-testid="chat-tool-card" data-row-key={key} data-turn={toolTurn} className={CARD_CLASS}>
        {tools.map((t, i) => <ToolRow key={`${key}:${t.id}`} entry={t} last={i === tools.length - 1} loadBody={loadBody} loadImage={loadImage} open={openTools.has(t.id)} onOpenChange={(next) => setToolOpen(t.id, next)} />)}
      </div>,
    );
    tools = [];
  };
  model.forEach((row) => {
    if (row.kind === "summary") {
      flush();
      const id = row.turn.id;
      rows.push(
        <div key={`summary-${id}`} data-row-key={`summary-${id}`} data-turn={id}>
          <TurnSummary turn={row.turn} open={openSet.has(id)} onToggle={() => onToggleTurn?.(id)} />
        </div>,
      );
      return;
    }
    const e = row.entry;
    const turnId = turnOfEntry.get(e.id) ?? "";
    if (e.kind === "tool") {
      if (cards) { toolTurn = turnId; tools.push(e); return; }
      flush();
      rows.push(
        <div key={`tools-${e.id}`} data-testid="chat-tool-card" data-row-key={`tools-${e.id}`} data-turn={turnId} className={CARD_CLASS}>
          <ToolRow entry={e} last loadBody={loadBody} loadImage={loadImage} open={openTools.has(e.id)} onOpenChange={(next) => setToolOpen(e.id, next)} />
        </div>,
      );
      return;
    }
    flush();
    // the bubble is the row (a flex child of the column: `self-end` keeps it on the right)
    if (e.kind === "user") rows.push(<MessageBubble key={e.id} rowKey={e.id} turn={turnId} text={e.text} mine images={<TranscriptImages id={e.id} count={e.imageCount} loadImage={loadImage} />} />);
    else {
      rows.push(
        <div key={e.id} data-row-key={e.id} data-turn={turnId} className="flex items-start gap-2.5">
          <div className="pt-1"><AgentMark tone="idle" seed={program ?? seed} /></div>
          <div className="min-w-0 flex-1"><MessageBubble text={e.text} mine={false} root={root ?? ""} live={liveEntry?.id === e.id} onOpenFile={onOpenFile} /></div>
        </div>,
      );
    }
  });
  flush();
  return <AnchoredRows rows={rows} fold={fold} scrollRef={scrollRef} />;
}
