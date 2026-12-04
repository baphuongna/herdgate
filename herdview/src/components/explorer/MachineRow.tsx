/*
 * Vòng 4: hàng gốc của một máy trong Explorer — mũi tên thu/mở, chấm trạng thái, tên, huy hiệu
 * "đang chờ" và menu ⋯ (Mở chi tiết · Kết nối/Chuyển · Sao chép địa chỉ).
 */
import { ChevronDown, ChevronRight, Copy, Ellipsis, Info, PlugZap, RefreshCw, Unplug } from "lucide-react";
import { Menu, type MenuGroup, type MenuItem } from "@/components/kit";
import { useT } from "@/lib/i18n";
import type { MachineNode } from "@/lib/client/explorer-model";
import { STATE_WORD, lastSeenLine, machineLabel, machineShortLabel } from "./labels";

export interface MachineRowActions {
  onToggle: () => void;
  onOpenDetails?: () => void;
  /** Host đã lưu: mở kết nối thêm vào fleet (không thay host nào). */
  onConnect?: () => void;
  /** Host đã pair đang kết nối: ngắt (rời fleet cho tới khi mở lại). */
  onDisconnect?: () => void;
  /** Host Herdr mất kết nối: thử lại. */
  onRetry?: () => void;
  /** Máy fleet hc: `machine.connect`. */
  onDial?: () => void;
  onCopyAddress?: () => void;
}

export function MachineRow({ node, open, actions }: { node: MachineNode; open: boolean; actions: MachineRowActions }) {
  const { t } = useT();
  const label = machineLabel(node, t);
  const stateWord = t(STATE_WORD[node.state]);
  const Chevron = open ? ChevronDown : ChevronRight;


  const connectItems: MenuItem[] = ([
    actions.onConnect ? { label: t("explorer4.connect"), icon: <PlugZap className="size-3.5" aria-hidden="true" />, onSelect: actions.onConnect } : null,
    actions.onDisconnect ? { label: t("explorer4.disconnect"), icon: <Unplug className="size-3.5" aria-hidden="true" />, onSelect: actions.onDisconnect } : null,
    actions.onRetry ? { label: t("explorer4.retry"), icon: <RefreshCw className="size-3.5" aria-hidden="true" />, onSelect: actions.onRetry } : null,
    actions.onDial ? { label: t("explorer4.dial"), icon: <PlugZap className="size-3.5" aria-hidden="true" />, onSelect: actions.onDial } : null,
  ] as Array<MenuItem | null>).filter((item): item is MenuItem => item !== null);
  const groups: MenuGroup[] = [
    { entries: [{ label: t("explorer4.openDetails"), icon: <Info className="size-3.5" aria-hidden="true" />, disabled: !actions.onOpenDetails, onSelect: actions.onOpenDetails }] },
    { entries: connectItems },
    { entries: [{ label: t("explorer4.copyAddress"), icon: <Copy className="size-3.5" aria-hidden="true" />, disabled: !node.address || !actions.onCopyAddress, onSelect: actions.onCopyAddress }] },
  ];

  return (
    <div className="hv-x4-machine" data-state={node.state} data-kind={node.kind} data-last-known={node.lastKnown || undefined} data-testid="x4-machine-row">
      <button
        type="button"
        className="hv-x4-machine__toggle"
        aria-expanded={open}
        aria-label={t(open ? "explorer4.collapse" : "explorer4.expand", { name: label })}
        onClick={actions.onToggle}
      >
        <Chevron className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="hv-x4-dot" data-state={node.state} role="img" aria-label={stateWord} title={stateWord} />
        <span className="hv-x4-machine__name" title={node.address ? `${label}
${node.address}` : label}>{machineShortLabel(node, t)}</span>
        {node.kind === "saved" && !open && <span className="hv-x4-machine__seen">{lastSeenLine(node, t)}</span>}
        {/* Máy đang có dữ liệu: đọc lướt được nó lớn cỡ nào mà không phải mở ra. */}
        {node.kind === "fleet" && node.summary.panes === 0 && (
          <span className="hv-x4-machine__seen">{node.state === "online" ? t("explorer4.noTerminalsShort") : stateWord}</span>
        )}
        {node.kind !== "saved" && node.summary.panes > 0 && (
          <span className="hv-x4-machine__seen">
            {node.summary.spaces > 0
              ? t("explorer4.summary", { spaces: node.summary.spaces, panes: node.summary.panes })
              : t(node.summary.panes === 1 ? "explorer.paneCountOne" : "explorer.paneCount", { n: node.summary.panes })}
          </span>
        )}
      </button>
      {node.waiting > 0 && (
        <span className="hv-x4-badge" role="status" aria-label={t("explorer4.waiting", { n: node.waiting })} title={t("explorer4.waiting", { n: node.waiting })}>
          {node.waiting}
        </span>
      )}
      <Menu
        label={t("explorer4.actionsFor", { name: label })}
        groups={groups}
        trigger={({ triggerProps }) => (
          <button {...triggerProps} type="button" className="hv-x4-more" aria-label={t("explorer4.actionsFor", { name: label })} data-testid="x4-machine-menu">
            <Ellipsis className="size-3.5" aria-hidden="true" />
          </button>
        )}
      />
    </div>
  );
}
