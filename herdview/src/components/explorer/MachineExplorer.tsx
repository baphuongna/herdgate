/*
 * Vòng 4 (§13.3): rail Explorer theo ngữ pháp Machine → Space → Tab → Pane.
 *
 *   ▾ ● gate-01            ← host Herdr đang kết nối: chính `WorkspaceTree` (nhúng) bên dưới
 *   ▾ ● build-box          ← máy fleet hc: terminal của nó
 *   ▸ ○ laptop-home        ← host đã lưu: thu gọn, tóm tắt last-known, nút Kết nối
 *   ＋ Thêm máy
 *
 * Một kết nối mỗi lúc: bấm Kết nối trên host khác luôn qua ConfirmDialog. Mất kết nối thì vẽ
 * bản last-known (mờ) kèm banner "Mất kết nối · Thử lại", không chỉ skeleton.
 */
import { useCallback, useState } from "react";
import { Plus } from "lucide-react";
import { ConfirmDialog, Empty, toast } from "@/components/kit";
import { WorkspaceTree } from "@/components/WorkspaceTree";
import { session } from "@/lib/client/session";
import { paneConfirmed } from "@/lib/client/machines";
import type { MachineNode } from "@/lib/client/explorer-model";
import { useT } from "@/lib/i18n";
import { MachineRow, type MachineRowActions } from "./MachineRow";
import { LastKnownSpaces, OfflineBanner, OfflineEmpty, SavedSummary, TerminalList } from "./MachineBody";
import { connectSaved, retryConnection, useHostCacheWriter, useMachineSources } from "./useMachineSources";
import { machineLabel } from "./labels";
import "@/styles/explorer4.css";

export interface MachineExplorerProps {
  compact?: boolean;
  visible?: boolean;
  waitingKeys: ReadonlySet<string>;
  onPicked?: () => void;
  /** Mở trang chi tiết máy (`MachinesView machineId=…`). */
  onOpenMachine?: (id: string) => void;
  /** "+ Thêm máy": người gọi mở luồng ghép đôi / thêm máy SSH. */
  onAddMachine?: () => void;
}

/** Host đã lưu mặc định thu gọn; host đang kết nối và fleet mặc định mở. */
const defaultOpen = (node: MachineNode): boolean => node.kind !== "saved";

export function MachineExplorer({ compact = false, visible = true, waitingKeys, onPicked, onOpenMachine, onAddMachine }: MachineExplorerProps) {
  const { t } = useT();
  const { state, active, nodes } = useMachineSources(waitingKeys);
  useHostCacheWriter(active, state);
  const [openById, setOpenById] = useState<Readonly<Record<string, boolean>>>({});
  const [pending, setPending] = useState<MachineNode | null>(null);

  const isOpen = (node: MachineNode): boolean => openById[node.id] ?? defaultOpen(node);
  const toggle = (node: MachineNode): void => setOpenById((current) => ({ ...current, [node.id]: !isOpen(node) }));
  const hasLiveConnection = nodes.some((node) => node.kind === "herdr");

  const openPane = useCallback((key: string): void => {
    if (!session.terminal(key)) return;
    session.select(key);
    onPicked?.();
  }, [onPicked]);
  const canOpen = useCallback((key: string): boolean => {
    const terminal = session.terminal(key);
    return terminal !== null && paneConfirmed(session.state, terminal);
  }, []);

  const reportGone = (): void => { toast({ tone: "warning", message: t("explorer4.deviceGone") }); };

  const confirmSwitch = async (): Promise<void> => {
    if (!pending?.saved) return;
    if (connectSaved(pending.saved) === "gone") reportGone();
    setPending(null);
  };

  const copyAddress = (address: string): void => {
    const clipboard = globalThis.navigator?.clipboard;
    if (!clipboard) { toast({ tone: "warning", message: t("explorer4.copyFailed") }); return; }
    clipboard.writeText(address).then(
      () => toast({ tone: "ok", message: t("explorer4.copied") }),
      () => toast({ tone: "warning", message: t("explorer4.copyFailed") }),
    );
  };

  const dial = (name: string): void => {
    session.connectMachine(name).catch((error: unknown) => {
      toast({ tone: "danger", message: t("explorer4.detail.failed", { error: error instanceof Error ? error.message : String(error) }) });
    });
  };

  const actionsFor = (node: MachineNode): MachineRowActions => ({
    onToggle: () => toggle(node),
    onOpenDetails: onOpenMachine ? () => onOpenMachine(node.id) : undefined,
    onConnect: node.kind === "saved" && node.saved ? () => setPending(node) : undefined,
    onRetry: node.kind === "herdr" && node.state === "offline"
      ? () => { if (retryConnection(active, node.saved) === "gone") reportGone(); }
      : undefined,
    onDial: node.kind === "fleet" && node.fleetName && state.status === "online" && session.canAct
      ? () => dial(node.fleetName!)
      : undefined,
    onCopyAddress: node.address ? () => copyAddress(node.address!) : undefined,
  });

  const body = (node: MachineNode) => {
    if (node.kind === "saved") return <SavedSummary node={node} onConnect={() => setPending(node)} />;
    if (node.kind === "fleet") {
      // Máy trống: hàng máy đã nói "Chưa có terminal", không cần thêm một dòng ghi chú.
      if (node.terminals.length === 0 && !node.lastKnown) return null;
      return <TerminalList leaves={node.terminals} canOpen={canOpen} onOpen={openPane} selected={state.selected} dimmed={node.lastKnown} label={machineLabel(node, t)} />;
    }
    // Host Herdr: trực tiếp thì là chính WorkspaceTree; mất kết nối thì bản last-known.
    if (node.state === "online") {
      return (
        <>
          <WorkspaceTree embedded compact={compact} visible={visible} waitingKeys={waitingKeys} onPicked={onPicked} />
          {node.terminals.length > 0 && (
            <TerminalList leaves={node.terminals} canOpen={canOpen} onOpen={openPane} selected={state.selected} label={t("explorer4.localTerminals")} heading={t("explorer4.terminalsHeading")} />
          )}
        </>
      );
    }
    const retry = node.state === "offline" ? actionsFor(node).onRetry : undefined;
    const empty = node.spaces.length === 0 && node.terminals.length === 0;
    return (
      <>
        <OfflineBanner onRetry={retry} connecting={node.state === "connecting"} />
        {empty ? (node.state === "offline" && <OfflineEmpty onRetry={retry} />) : (
          <>
            <LastKnownSpaces spaces={node.spaces} />
            {node.terminals.length > 0 && <TerminalList leaves={node.terminals} canOpen={canOpen} onOpen={openPane} selected={state.selected} dimmed />}
          </>
        )}
      </>
    );
  };

  const pendingName = pending ? machineLabel(pending, t) : "";
  return (
    <section className="hv-x4" data-compact={compact || undefined} aria-label={t("explorer4.railAria")} data-testid="x4-explorer">
      <div className="hv-x4-scroll">
        {nodes.length === 0 ? (
          <Empty
            art="nothing"
            message={t("explorer4.emptyTitle")}
            text={t("explorer4.emptyBody")}
            testId="x4-empty"
            action={onAddMachine && <button type="button" className="hv-x4-button" onClick={onAddMachine}>{t("explorer4.addMachine")}</button>}
          />
        ) : (
          <ul className="hv-x4-machines">
            {nodes.map((node) => {
              const open = isOpen(node);
              return (
                <li key={node.id} className="hv-x4-node" data-state={node.state}>
                  <MachineRow node={node} open={open} actions={actionsFor(node)} />
                  {/* Cây Herdr giữ mount khi thu gọn: các effect của nó (nhớ pane, theo focus) không bị ngắt. */}
                  <div className="hv-x4-body" hidden={!open} data-last-known={node.lastKnown || undefined}>
                    {body(node)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <footer className="hv-x4-footer">
        <button type="button" className="hv-x4-add" onClick={onAddMachine} disabled={!onAddMachine} data-testid="x4-add-machine">
          <Plus className="size-3.5" aria-hidden="true" /> {t("explorer4.addMachine")}
        </button>
      </footer>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title={hasLiveConnection ? t("explorer4.switchTitle", { name: pendingName }) : t("explorer4.connectTitle", { name: pendingName })}
        description={hasLiveConnection ? t("explorer4.switchBody") : t("explorer4.connectBody")}
        confirmLabel={hasLiveConnection ? t("explorer4.switchConfirm") : t("explorer4.connect")}
        onConfirm={confirmSwitch}
        testId="x4-switch-confirm"
      />
    </section>
  );
}

