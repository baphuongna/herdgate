/*
 * Vòng 4 (§13.3): rail Explorer theo ngữ pháp Machine → Space → Tab → Pane.
 *
 *   ▾ ● Host cục bộ        ← máy này: chính `WorkspaceTree` (nhúng) bên dưới, rồi terminal herdr-core
 *   ▾ ● build-box          ← máy fleet hc của máy này
 *   ▾ ● laptop-tui         ← host đã pair: cây của riêng nó, trên kết nối riêng (Đợt 5: cùng lúc)
 *   ▸ ○ laptop-home        ← host đã lưu chưa mở: thu gọn, tóm tắt last-known, nút Kết nối
 *   ＋ Thêm máy
 *
 * Đợt 5: mọi host cùng kết nối. Bấm Kết nối trên host đã lưu chỉ *thêm* kết nối (không thay host nào);
 * bấm vào pane của host nào thì host đó lên màn hình Workbench. Mất kết nối thì vẽ bản last-known
 * (mờ) kèm banner "Mất kết nối · Thử lại", không chỉ skeleton.
 */
import { useCallback, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Empty, toast } from "@/components/kit";
import { WorkspaceTree } from "@/components/WorkspaceTree";
import { HostProvider, type HostId } from "@/lib/client/hosts";
import { paneConfirmed } from "@/lib/client/machines";
import { nodeHostId, type MachineNode } from "@/lib/client/explorer-model";
import { buildRoster } from "@/lib/client/roster";
import { useT } from "@/lib/i18n";
import { MachineRow, type MachineRowActions } from "./MachineRow";
import { LastKnownSpaces, OfflineBanner, OfflineEmpty, SavedSummary, TerminalList } from "./MachineBody";
import { connectSaved, disconnectHost, retryHost, useHostCacheWriter, useMachineSources } from "./useMachineSources";
import { machineLabel } from "./labels";
import "@/styles/explorer4.css";

export interface MachineExplorerProps {
  compact?: boolean;
  visible?: boolean;
  onPicked?: () => void;
  /** Mở trang chi tiết máy (`MachinesView machineId=…`). */
  onOpenMachine?: (id: string) => void;
  /** "+ Thêm máy": người gọi mở luồng ghép đôi / thêm máy SSH. */
  onAddMachine?: () => void;
}

/** Host đã lưu mặc định thu gọn; host đang kết nối và fleet mặc định mở. */
const defaultOpen = (node: MachineNode): boolean => node.kind !== "saved";

export function MachineExplorer({ compact = false, visible = true, onPicked, onOpenMachine, onAddMachine }: MachineExplorerProps) {
  const { t } = useT();
  const { hosts, nodes } = useMachineSources();
  // Đợt 5: the host the Workbench shows (its row is marked in the rail).
  const shownId = hosts.find((item) => item.host.active)?.host.id ?? "local";
  useHostCacheWriter(hosts);
  const [openById, setOpenById] = useState<Readonly<Record<string, boolean>>>({});

  const isOpen = (node: MachineNode): boolean => openById[node.id] ?? defaultOpen(node);
  const toggle = (node: MachineNode): void => setOpenById((current) => ({ ...current, [node.id]: !isOpen(node) }));
  const hostOf = (node: MachineNode): (typeof hosts)[number]["host"] | null => hosts.find((item) => item.host.id === nodeHostId(node))?.host ?? null;

  const openPane = useCallback((hostId: HostId, key: string): void => {
    const host = hosts.find((item) => item.host.id === hostId)?.host;
    if (!host?.terminal(key)) return;
    host.show(key);
    onPicked?.();
  }, [hosts, onPicked]);
  const canOpen = useCallback((hostId: HostId, key: string): boolean => {
    const live = hosts.find((item) => item.host.id === hostId);
    const terminal = live?.host.terminal(key);
    return terminal !== null && terminal !== undefined && paneConfirmed(live!.state, terminal);
  }, [hosts]);

  const reportGone = (): void => { toast({ tone: "warning", message: t("explorer4.deviceGone") }); };

  const connect = (node: MachineNode): void => {
    if (!node.saved || connectSaved(node.saved) === "gone") reportGone();
  };

  const copyAddress = (address: string): void => {
    const clipboard = globalThis.navigator?.clipboard;
    if (!clipboard) { toast({ tone: "warning", message: t("explorer4.copyFailed") }); return; }
    clipboard.writeText(address).then(
      () => toast({ tone: "ok", message: t("explorer4.copied") }),
      () => toast({ tone: "warning", message: t("explorer4.copyFailed") }),
    );
  };

  const dial = (hostId: HostId, name: string): void => {
    hostOf({ hostId } as MachineNode)?.connectMachine(name).catch((error: unknown) => {
      toast({ tone: "danger", message: t("explorer4.detail.failed", { error: error instanceof Error ? error.message : String(error) }) });
    });
  };

  const actionsFor = (node: MachineNode): MachineRowActions => {
    const host = hostOf(node);
    return {
      onToggle: () => toggle(node),
      onOpenDetails: onOpenMachine ? () => onOpenMachine(node.id) : undefined,
      onConnect: node.kind === "saved" && node.saved ? () => connect(node) : undefined,
      onRetry: node.kind === "herdr" && node.state === "offline" && host
        ? () => { if (retryHost(host) === "gone") reportGone(); }
        : undefined,
      onDisconnect: node.kind === "herdr" && node.transport === "cloud" && host ? () => disconnectHost(host) : undefined,
      onDial: node.kind === "fleet" && node.fleetName && host && node.state !== "online" && host.canAct
        ? () => dial(host.id, node.fleetName!)
        : undefined,
      onCopyAddress: node.address ? () => copyAddress(node.address!) : undefined,
    };
  };

  const body = (node: MachineNode) => {
    if (node.kind === "saved") return <SavedSummary node={node} onConnect={() => connect(node)} />;
    const host = hostOf(node);
    const hostId = node.hostId ?? "local";
    if (node.kind === "fleet") {
      // Máy trống: hàng máy đã nói "Chưa có terminal", không cần thêm một dòng ghi chú.
      if (node.terminals.length === 0 && !node.lastKnown) return null;
      return <TerminalList leaves={node.terminals} canOpen={(key) => canOpen(hostId, key)} onOpen={(key) => openPane(hostId, key)} selected={host?.active ? host.state.selected : null} dimmed={node.lastKnown} label={machineLabel(node, t)} />;
    }
    // Host Herdr: trực tiếp thì là chính WorkspaceTree của host đó; mất kết nối thì bản last-known.
    if (node.state === "online" && host) {
      return (
        <>
          <HostTree host={host} compact={compact} visible={visible} onPicked={onPicked} />
          {node.terminals.length > 0 && (
            <TerminalList leaves={node.terminals} canOpen={(key) => canOpen(hostId, key)} onOpen={(key) => openPane(hostId, key)} selected={host.active ? host.state.selected : null} label={t("explorer4.localTerminals")} heading={t("explorer4.terminalsHeading")} />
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
            {node.terminals.length > 0 && <TerminalList leaves={node.terminals} canOpen={(key) => canOpen(hostId, key)} onOpen={(key) => openPane(hostId, key)} selected={null} dimmed />}
          </>
        )}
      </>
    );
  };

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
                // Đợt 5: the host the Workbench shows is marked in the rail (a hairline of the accent colour).
                <li key={node.id} className="hv-x4-node" data-state={node.state} data-host={node.hostId ?? undefined}
                  data-on-screen={(node.kind === "herdr" && hosts.length > 1 && (node.hostId ?? "local") === shownId) || undefined}>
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
    </section>
  );
}

/** Cây Space → Tab → Pane của một host, trên session của chính host đó. */
function HostTree({ host, compact, visible, onPicked }: { host: (ReturnType<typeof useMachineSources>)["hosts"][number]["host"]; compact: boolean; visible: boolean; onPicked?: () => void }): React.ReactNode {
  const waitingKeys = useMemo(() => buildRoster(host.state).waitingKeys, [host.state]);
  return (
    <HostProvider host={host}>
      <WorkspaceTree embedded compact={compact} visible={visible} waitingKeys={waitingKeys} onPicked={onPicked} />
    </HostProvider>
  );
}
