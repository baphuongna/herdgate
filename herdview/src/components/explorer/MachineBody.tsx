/*
 * Vòng 4: phần thân dưới mỗi hàng máy (trừ cây Herdr trực tiếp — phần đó là `WorkspaceTree`
 * nhúng). Terminal của fleet, space last-known (mờ), tóm tắt host đã lưu, banner mất kết nối.
 */
import { CloudOff, PlugZap, RefreshCw, SquareTerminal } from "lucide-react";
import { TreeView, type TreeNode } from "@tavrix/components/tree-view/index";
import { Empty } from "@/components/kit";
import { useT } from "@/lib/i18n";
import type { MachineNode, PaneLeaf, SpaceNode } from "@/lib/client/explorer-model";
import { LANE_WORD_KEY } from "@/lib/client/pane-lane";
import { lastSeenLine, paneName, paneRowState } from "./labels";

/** Số terminal hiện trong rail trước khi gom thành "+N nữa" (trang chi tiết hiện đủ). */
export const RAIL_TERMINAL_LIMIT = 12;

type LeafState = NonNullable<ReturnType<typeof paneRowState>>;
/* Glyph của Herdr (ui/status.rs): ◉ đang chờ, ● đang chạy hoặc xong việc, ○ rảnh; một agent không báo
   trạng thái thì không có glyph của Herdr — dấu "·" mờ, cùng chữ "chưa biết" của bảng làn (D05). */
const LEAF_GLYPH: Record<LeafState, string> = { waiting: "◉", running: "●", done: "●", idle: "○", unknown: "·", off: "·" };
const LEAF_TONE: Record<LeafState, string> = { waiting: "warning", running: "info", done: "success", idle: "neutral", unknown: "muted", off: "muted" };
const LEAF_STATE_KEY = { ...LANE_WORD_KEY, off: "kit.off" } as const satisfies Record<LeafState, string>;

export function TerminalList({ leaves, canOpen, onOpen, selected, dimmed = false, label, heading }: {
  leaves: readonly PaneLeaf[];
  canOpen: (key: string) => boolean;
  onOpen: (key: string) => void;
  selected: string | null;
  dimmed?: boolean;
  label?: string;
  /** Tiêu đề nhóm, như "Spaces" của cây: tách terminal lẻ khỏi các Space phía trên. */
  heading?: string;
}) {
  const { t } = useT();
  if (leaves.length === 0) return <p className="hv-x4-note">{t("explorer4.noTerminals")}</p>;
  const shown = leaves.slice(0, RAIL_TERMINAL_LIMIT);
  const rest = leaves.length - shown.length;
  const openable = (key: string): boolean => !dimmed && canOpen(key);
  // Cùng TreeView của book như cây Spaces: một cấp, glyph trạng thái của Herdr dẫn đầu mỗi dòng.
  const items: TreeNode[] = shown.map((leaf) => {
    const state = paneRowState(leaf);
    const word = state ? t(LEAF_STATE_KEY[state]) : null;
    return {
      id: leaf.key,
      label: paneName({ primary: leaf.label, untitled: leaf.untitled }, t),
      disabled: !openable(leaf.key),
      icon: (
        <span className="hv-x-glyph" data-tone={state ? LEAF_TONE[state] : "muted"} role="img" aria-label={word ?? t("pane.state.shell")} title={word ?? t("pane.state.shell")}>
          {/* Shell trơn không báo trạng thái: icon terminal thay cho dấu "·". */}
          {state ? LEAF_GLYPH[state] : <SquareTerminal className="size-3.5" aria-hidden="true" />}
        </span>
      ),
      ...(leaf.detail || leaf.waiting ? {
        meta: (
          <span className="hv-x-meta">
            {leaf.detail && <span className="hv-x-sub">{leaf.detail}</span>}
            {leaf.waiting && <span className="hv-x-needs">{t(LANE_WORD_KEY.waiting)}</span>}
          </span>
        ),
      } : {}),
    };
  });
  return (
    <div className="hv-x4-terminals" data-dimmed={dimmed || undefined} data-testid="x4-terminals">
      {heading && (
        <p className="hv-x4-heading">
          <span>{heading}</span>
          <span className="hv-x-count">{leaves.length}</span>
        </p>
      )}
      <TreeView
        items={items}
        selected={selected}
        guides={false}
        aria-label={label}
        onSelect={(key) => { if (openable(key)) onOpen(key); }}
      />
      {rest > 0 && <p className="hv-x4-note">{t("explorer4.moreTerminals", { n: rest })}</p>}
    </div>
  );
}

/** Space đã thấy lần cuối: chỉ đọc, vẽ mờ — không mở được pane nào từ bản này. */
export function LastKnownSpaces({ spaces }: { spaces: readonly SpaceNode[] }) {
  const { t } = useT();
  if (spaces.length === 0) return null;
  return (
    <ul className="hv-x4-spaces" data-dimmed="true" aria-label={t("explorer4.lastKnownAria")}>
      {spaces.map((space) => (
        <li key={space.id} className="hv-x4-space">
          <span className="hv-x4-space__name">{space.label}</span>
          <span className="hv-x4-space__count">{space.panes.length}</span>
          {space.panes.length > 0 && (
            <ul className="hv-x4-space__panes">
              {(space.tabs.length > 0 ? space.tabs.flatMap((tab) => tab.panes.map((pane) => ({ pane, tab: tab.label }))) : space.panes.map((pane) => ({ pane, tab: null })))
                .slice(0, RAIL_TERMINAL_LIMIT)
                .map(({ pane, tab }) => (
                  <li key={pane.key} className="hv-x4-space__pane">{[paneName({ primary: pane.label, untitled: pane.untitled }, t), tab, pane.detail].filter(Boolean).join(" · ")}</li>
                ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Banner "Mất kết nối · Thử lại" trên dữ liệu last-known của host đang là subject. */
export function OfflineBanner({ onRetry, connecting }: { onRetry?: () => void; connecting: boolean }) {
  const { t } = useT();
  return (
    <div className="hv-x4-banner" role="status" data-testid="x4-offline-banner">
      <CloudOff className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="hv-x4-banner__text">
        <strong>{connecting ? t("explorer4.state.connecting") : t("explorer4.disconnected")}</strong>
        {" · "}
        {t("explorer4.disconnectedBody")}
      </span>
      {onRetry && !connecting && (
        <button type="button" className="hv-x4-link" onClick={onRetry}>
          <RefreshCw className="size-3" aria-hidden="true" /> {t("explorer4.retry")}
        </button>
      )}
    </div>
  );
}

/** Host đã lưu: dòng "thấy lần cuối", tóm tắt mờ và nút Kết nối (mở xác nhận). */
export function SavedSummary({ node, onConnect }: { node: MachineNode; onConnect: () => void }) {
  const { t } = useT();
  return (
    <div className="hv-x4-saved" data-testid="x4-saved-summary">
      <p className="hv-x4-note">
        {lastSeenLine(node, t)}
        {node.lastSeenAt !== null && ` · ${t("explorer4.summary", { spaces: node.summary.spaces, panes: node.summary.panes })}`}
      </p>
      <LastKnownSpaces spaces={node.spaces} />
      <button type="button" className="hv-x4-button" onClick={onConnect} data-testid="x4-connect">
        <PlugZap className="size-3.5" aria-hidden="true" /> {t("explorer4.connect")}
      </button>
    </div>
  );
}

/** Host mất kết nối mà trình duyệt chưa giữ gì: minh hoạ "offline" thay cho skeleton trống. */
export function OfflineEmpty({ onRetry }: { onRetry?: () => void }) {
  const { t } = useT();
  return (
    <Empty
      art="offline"
      message={t("explorer4.offlineTitle")}
      text={t("explorer4.offlineBody")}
      testId="x4-offline-empty"
      action={onRetry && <button type="button" className="hv-x4-button" onClick={onRetry}>{t("explorer4.retry")}</button>}
    />
  );
}
