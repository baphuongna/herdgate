/*
 * Đợt 4d (§13.9): bảng máy của màn Machines — cùng danh sách với sidebar (`MachineNode`), mỗi máy một
 * hàng cùng kiểu, cột Pane chỉ có pane của chính máy đó. Thao tác của máy herdr-core (kết nối, đổi
 * tên, xoá) nằm trong menu ⋯ của từng hàng như sidebar; khối "herdr-core machines" gập riêng đã bỏ.
 *
 *   Tên                                   Trạng thái                Pane
 *   Local host  Herdr TUI · local bridge   ● Trực tuyến  [Mở] [⋯]    pi · Ecom, Shell 2 …
 *   home-tui    herdr-core · 8 pane        ● Trực tuyến  [⋯]         claude · api …
 *   home        gate · đã lưu              ? Chưa kiểm   [Mở] [⋯]    Pane báo lần trước: …
 */
import { useState } from "react";
import {
  ArrowDown, ArrowUp, ArrowUpRight, Copy, Ellipsis, Eye, EyeOff, Globe, Info, Laptop, Pencil, Plus, PlugZap, RefreshCw, Server, Trash2, Unplug,
} from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Menu, Row, RowAction, toast, type MenuGroup, type RowState } from "@/components/kit";
import { opAvailable } from "@/components/workbench/availability";
import { MachineDialog, type MachineDialogRequest } from "@/components/machines/MachineDialog";
import { useFleetMachines } from "@/components/machines/MachineDetail";
import { HerdrMachinesSection } from "@/components/machines/HerdrMachinesSection";
import { PaneSummary } from "@/components/machines/PaneSummary";
import { ConnectionPathMark, Parts } from "@/components/machines/ConnectionLine";
import { connectSaved, disconnectHost, retryHost, type LiveSource } from "@/components/explorer/useMachineSources";
import { machineShortLabel } from "@/components/explorer/labels";
import { HostProvider, hosts, useHost, useSession, type HostId, type HostSession } from "@/lib/client/hosts";
import { cacheSummary, moveRow, openablePanes, paneConfirmed, type ActiveHost, type HostHealth, type PaneFilter } from "@/lib/client/machines";
import { isPinnedRow, nodePaneKeys, rowHealth, tableRowHidden, type MachineTableRow } from "@/lib/client/machines-table";
import { nodeHostId, type MachineNode, type PaneLeaf } from "@/lib/client/explorer-model";
import type { HcMachineView } from "@/lib/client/s6-machines-rpc";
import { identityFacts, machineStateWord, parseMachine } from "@/lib/client/s6-machines-rpc";
import { useT, type MessageKey } from "@/lib/i18n";

/** Tên backend là tên sản phẩm: giống nhau ở mọi ngôn ngữ. */
const BACKEND_NAME: Record<string, string> = { tui: "Herdr TUI", hc: "herdr-core" };
const HEALTH_KEY: Record<HostHealth, MessageKey> = { online: "machines.health.online", offline: "machines.health.offline", checking: "machines.health.checking", unknown: "unverified" };
const HEALTH_GLYPH: Record<HostHealth, string> = { online: "●", offline: "×", checking: "◐", unknown: "?" };
const HEALTH_ROW_STATE: Record<HostHealth, RowState> = { online: "running", offline: "off", checking: "waiting", unknown: "idle" };
/** Số tên pane tối đa trong dòng "pane báo lần trước" của host đã lưu. */
const LAST_PANES_SHOWN = 6;
const ICON = "size-3.5";

export interface MachinesTableProps {
  rows: readonly MachineTableRow[];
  drawn: readonly MachineTableRow[];
  active: ActiveHost;
  order: readonly string[];
  hidden: readonly string[];
  paneFilter: PaneFilter;
  onSetOrder: (order: string[]) => void;
  onToggleHidden: (key: string) => void;
  onOpenPane: (key: string) => void;
  /** Đợt 5: a pane of the row's host, whichever host is on screen. */
  onOpenPaneAt?: (host: HostId, key: string) => void;
  onOpenWorkbench: () => void;
  onOpenMachine?: (id: string) => void;
  onOpenSaved: (gate: string, deviceId: string) => void;
  /** Đợt 5: every connected host, so each row acts on its own host's session. */
  fleet?: readonly LiveSource[];
  /** Mở luồng ghép đôi; không có ở bản operator. */
  onPair?: () => void;
  onNotice: (text: string | null) => void;
}

/** Thao tác chính của hàng, dùng chung cho bảng (nút) và hàng điện thoại (RowAction). */
interface PrimaryAction {
  label: string;
  onSelect: () => void;
}

export function MachinesTable(props: MachinesTableProps) {
  const session = useHost();
  const { t } = useT();
  const state = useSession();
  // Đợt 5: a row acts on its own host — the one on screen for the rows of that host, the matching
  // session for another host's rows. Without a fleet the table is the single host it always was.
  const { byHost: fleetRows, reload } = useFleetMachines(props.fleet ?? []);
  const [dialog, setDialog] = useState<{ request: MachineDialogRequest; host: HostSession } | null>(null);
  const request = dialog?.request ?? null;
  const setRequest = (next: MachineDialogRequest | null): void => {
    if (next === null) return setDialog(null);
    setDialog({ request: next, host: requestHost ?? session });
  };
  let requestHost: HostSession | null = null;
  const [dialing, setDialing] = useState(false);
  // Một cổng cho mọi thao tác ghi máy herdr-core: backend hc online, scope act, snapshot hiện hành —
  // của đúng host của hàng.
  const hostOf = (node: MachineNode): HostSession => (node.hostId ? hosts.get(node.hostId) ?? session : session);
  const stateOf = (node: MachineNode) => hostOf(node).state;
  const writableOn = (host: HostSession): boolean => opAvailable(host.state, "machine.add", host.canAct, "hc") === "ok";
  const writeGate = opAvailable(state, "machine.add", session.canAct, "hc");
  const writable = writeGate === "ok";
  const hcOnline = state.status === "online" && !!state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online);
  const openableOn = (host: HostSession) => new Set(openablePanes(host.state, host.state.terminals).map((pane) => pane.key));
  const { drawn } = props;
  const ask = (host: HostSession, next: MachineDialogRequest): void => { requestHost = host; setDialog({ request: next, host }); };

  const labelOf = (row: MachineTableRow): string => {
    if (row.kind === "gate") return row.host.label;
    // Tên herdgate đặt cho host thắng; còn lại là đúng tên sidebar dùng.
    if (row.host && (row.host.kind === "saved" || (row.host.kind === "active" && row.host.gateHost))) return row.host.label;
    return machineShortLabel(row.node, t);
  };

  const sizeOf = (node: MachineNode): string | null => {
    if (node.summary.panes === 0) return node.kind === "fleet" && node.state === "online" ? t("explorer4.noTerminalsShort") : null;
    if (node.summary.spaces > 0) return t("explorer4.summary", { spaces: node.summary.spaces, panes: node.summary.panes });
    return t(node.summary.panes === 1 ? "explorer.paneCountOne" : "explorer.paneCount", { n: node.summary.panes });
  };

  /** Dòng thứ hai của ô tên: backend · đường nối · phiên bản · quy mô. */
  const detailOf = (row: MachineTableRow): string => {
    if (row.kind === "gate") return `${row.host.host.gateHost} · ${t("machines.gate.listed")}`;
    const { node, host } = row;
    if (node.kind === "saved" && host?.kind === "saved") {
      const listed = host.gateHost ? `${host.gateHost.gateHost} · ${t("machines.gate.thisDevice", { scope: host.saved.scope })} · ` : "";
      return listed + cacheSummary(host.cache);
    }
    const backends = node.kind === "fleet"
      ? [BACKEND_NAME.hc]
      : node.versions.filter((v) => v.online).map((v) => BACKEND_NAME[v.backend] ?? v.backend);
    const where = node.kind !== "fleet" && host?.kind === "active" ? host.detail : node.address;
    const version = node.kind === "fleet" ? node.versions[0]?.detail ?? null : null;
    return [backends.join(" + ") || null, where, version ? `hc ${version}` : null, sizeOf(node)].filter(Boolean).join(" · ");
  };

  const copyAddress = (address: string): void => {
    const clipboard = globalThis.navigator?.clipboard;
    if (!clipboard) { toast({ tone: "warning", message: t("explorer4.copyFailed") }); return; }
    clipboard.writeText(address).then(
      () => toast({ tone: "ok", message: t("explorer4.copied") }),
      () => toast({ tone: "warning", message: t("explorer4.copyFailed") }),
    );
  };

  /** `machine.connect`: hc trả lời trạng thái và danh tính của máy; vẽ đúng như hc nói. */
  const dial = async (dialHost: HostSession, name: string): Promise<void> => {
    if (dialing || !writableOn(dialHost)) return;
    setDialing(true);
    props.onNotice(null);
    try {
      const view = parseMachine(await dialHost.connectMachine(name));
      props.onNotice(view
        ? `${t("machines.dialAnswered", { name: view.name, state: machineStateWord(view.state), why: view.why ? ` — ${view.why}` : "" })} ${identityFacts(view).join(" · ")}`
        : t("machines.dialError", { name, error: "hc's answer did not name its identity fields." }));
    } catch (error) {
      props.onNotice(t("machines.dialError", { name, error: error instanceof Error ? error.message : String(error) }));
    } finally {
      setDialing(false);
      reload();
    }
  };

  const gone = (): void => { toast({ tone: "warning", message: t("explorer4.deviceGone") }); };
  /** A host that is not connected: a saved device is opened into the fleet, a dropped line retried. */
  const retry = (node: MachineNode): void => {
    if (node.kind === "saved" && node.saved) { if (connectSaved(node.saved) === "gone") gone(); return; }
    const host = hostOf(node);
    if (host && retryHost(host) === "gone") gone();
  };
  const disconnect = (node: MachineNode): void => { const host = hostOf(node); if (host) disconnectHost(host); };

  const fleetMachine = (node: MachineNode): HcMachineView | null =>
    node.kind === "fleet" && node.fleetName ? (fleetRows.get(node.hostId ?? "local") ?? []).find((machine) => machine.name === node.fleetName) ?? null : null;

  const primaryOf = (row: MachineTableRow): PrimaryAction | null => {
    if (row.kind === "gate") return props.onPair ? { label: t("machines.pairHost"), onSelect: props.onPair } : null;
    const { node } = row;
    if (node.kind === "herdr") {
      return node.state === "offline"
        ? { label: t("explorer4.retry"), onSelect: () => retry(node) }
        : { label: t("openWorkbench"), onSelect: () => { const host = hostOf(node); if (host && host.state.selected) host.show(host.state.selected); props.onOpenWorkbench(); } };
    }
    if (node.kind === "saved" && node.saved) {
      const saved = node.saved;
      return { label: t("machines.openHost"), onSelect: () => props.onOpenSaved(saved.gate, saved.deviceId) };
    }
    // Máy herdr-core đang nối thì không cần nút chính; chưa nối thì "Kết nối ngay".
    if (node.kind === "fleet" && node.fleetName && writableOn(hostOf(node)) && node.state !== "online") {
      const name = node.fleetName;
      return { label: t("machines.connectNow"), onSelect: () => void dial(hostOf(node), name) };
    }
    return null;
  };

  const menuOf = (row: MachineTableRow): MenuGroup[] => {
    const hidden = tableRowHidden(row, props.hidden);
    const hideItem = isPinnedRow(row) ? null : {
      label: hidden ? t("machines.showLabel") : t("machines.hide"),
      icon: hidden ? <Eye className={ICON} aria-hidden="true" /> : <EyeOff className={ICON} aria-hidden="true" />,
      onSelect: () => props.onToggleHidden(row.key),
    };
    if (row.kind === "gate") return [{ entries: [hideItem] }];
    const { node } = row;
    const machine = fleetMachine(node);
    const fleetName = node.kind === "fleet" ? node.fleetName : null;
    return [
      { entries: [props.onOpenMachine && { label: t("explorer4.openDetails"), icon: <Info className={ICON} aria-hidden="true" />, onSelect: () => props.onOpenMachine?.(node.id) }] },
      { entries: [
        node.kind === "herdr" && node.state === "offline" && { label: t("explorer4.retry"), icon: <RefreshCw className={ICON} aria-hidden="true" />, onSelect: () => retry(node) },
        node.kind === "herdr" && node.transport === "cloud" && { label: t("explorer4.disconnect"), icon: <Unplug className={ICON} aria-hidden="true" />, onSelect: () => disconnect(node) },
        fleetName ? { label: t("machines.connectNow"), icon: <PlugZap className={ICON} aria-hidden="true" />, disabled: !writableOn(hostOf(node)) || dialing, onSelect: () => void dial(hostOf(node), fleetName) } : null,
        node.kind === "fleet" && { label: t("machines.rename"), icon: <Pencil className={ICON} aria-hidden="true" />, disabled: !writableOn(hostOf(node)) || !machine, onSelect: () => { if (machine) ask(hostOf(node), { mode: "rename", machine }); } },
      ] },
      { entries: [
        { label: t("explorer4.copyAddress"), icon: <Copy className={ICON} aria-hidden="true" />, disabled: !node.address, onSelect: () => { if (node.address) copyAddress(node.address); } },
        hideItem,
      ] },
      // Xoá máy khỏi herdr-core mất cấu hình của nó: đỏ, cuối menu, và MachineDialog xin xác nhận.
      { entries: [node.kind === "fleet" && { label: t("machines.remove"), danger: true, icon: <Trash2 className={ICON} aria-hidden="true" />, disabled: !writableOn(hostOf(node)) || !machine, onSelect: () => { if (machine) ask(hostOf(node), { mode: "remove", machine }); } }] },
    ];
  };

  const lastPanesLine = (node: MachineNode): string | null => {
    const leaves: PaneLeaf[] = [...node.spaces.flatMap((space) => space.panes), ...node.terminals];
    if (leaves.length === 0) return null;
    const names = leaves.filter((leaf) => props.paneFilter === "all" || leaf.backend === props.paneFilter).slice(0, LAST_PANES_SHOWN).map((leaf) => leaf.label);
    return t("machines.lastPanes", { names: names.join(", ") || t("machines.noneInFilter") });
  };

  /** Cột Pane: pane trực tiếp của riêng máy này; host đã lưu thì bản báo lần trước. */
  const panesCell = (row: MachineTableRow) => {
    if (row.kind === "gate") return <p className="hv-s6-row-empty">{t("machines.gate.pairToSee")}</p>;
    const { node } = row;
    if (node.kind === "saved") {
      const line = lastPanesLine(node);
      return line && <p className="hv-s6-row-empty">{line}</p>;
    }
    const own = new Set(nodePaneKeys(node));
    const host = hostOf(node);
    const hostState = node.kind === "herdr" || node.kind === "fleet" ? host.state : state;
    const panes = hostState.terminals.filter((pane) => own.has(pane.key) && (props.paneFilter === "all" || pane.backend === props.paneFilter));
    if (panes.length === 0) {
      return <p className="hv-s6-row-empty">{own.size === 0 ? t("explorer4.noTerminalsShort") : t("machines.noPaneMatches")}</p>;
    }
    const hostId = node.hostId ?? "local";
    return (
      <PaneSummary panes={panes} metaByKey={hostState.metaByKey} openable={openableOn(host)}
        confirmed={(pane) => paneConfirmed(hostState, pane)}
        onOpenPane={(key) => (hostId === session.id ? props.onOpenPane(key) : props.onOpenPaneAt ? props.onOpenPaneAt(hostId, key) : host.show(key))}
        onShowAll={props.onOpenMachine ? () => props.onOpenMachine?.(node.id) : undefined} />
    );
  };

  const rowIcon = (row: MachineTableRow) => {
    if (row.kind === "node" && row.node.kind === "herdr") return <Laptop size={14} aria-hidden="true" />;
    if (row.kind === "node" && row.node.kind === "fleet") return <Server size={14} aria-hidden="true" />;
    return <Globe size={14} aria-hidden="true" />;
  };

  const moreMenu = (row: MachineTableRow, label: string) => (
    <Menu
      label={t("explorer4.actionsFor", { name: label })}
      groups={menuOf(row)}
      trigger={({ triggerProps }) => (
        <button {...triggerProps} type="button" className="hv-s6-more" aria-label={t("explorer4.actionsFor", { name: label })} data-testid="s6-row-menu">
          <Ellipsis size={14} aria-hidden="true" />
        </button>
      )}
    />
  );

  return (
    <>
      <table className="hv-s6-table" aria-label={t("machines.tableAria")}>
        <thead><HostHead /></thead>
        <tbody>
          {drawn.map((row, index) => {
            const label = labelOf(row);
            const health = rowHealth(row);
            const primary = primaryOf(row);
            const nodeId = row.kind === "node" ? row.node.id : null;
            return (
              <tr key={row.key} className="hv-s6-tr" data-kind={row.kind === "node" ? row.node.kind : "gate"} data-health={health} data-testid="s6-machine-row">
                <td className="hv-s6-td-name"><div className="hv-s6-cell-name">
                  {rowIcon(row)}
                  <h2 className="hv-s6-row-title">
                    {props.onOpenMachine && nodeId ? (
                      <button type="button" className="hv-s6-link" data-testid="s6-row-detail"
                        aria-label={t("explorer4.detail.openDetail", { name: label })}
                        onClick={() => props.onOpenMachine?.(nodeId)}>{label}</button>
                    ) : label}
                  </h2>
                  {row.kind === "node" && row.host?.kind === "active" && <ConnectionPathMark active={row.host.active} />}
                  {row.kind === "node" && row.host?.kind === "saved" && row.host.cache && <Badge size="sm" tone="neutral">{t("machines.cached")}</Badge>}
                  {row.kind === "gate" && <Badge size="sm" tone="neutral">{t("machines.gate.notPaired")}</Badge>}
                  {row.kind === "node" && row.node.waiting > 0 && (
                    <Badge size="sm" tone="warning">{t("explorer4.waiting", { n: row.node.waiting })}</Badge>
                  )}
                  <span className="hv-s6-row-detail"><Parts text={detailOf(row)} /></span>
                </div></td>
                <td className="hv-s6-td-status"><div className="hv-s6-cell-status">
                  <span className="hv-s6-state" data-health={health}>
                    <span aria-hidden="true">{HEALTH_GLYPH[health]}</span>{" "}{t(HEALTH_KEY[health])}
                  </span>
                  <span className="hv-s6-row-actions">
                    {primary && (
                      <Button variant={row.kind === "node" && row.node.kind === "saved" ? "primary" : "secondary"} size="sm" onClick={primary.onSelect}>{primary.label}</Button>
                    )}
                    {/* W4 2026-12-10: ⋯ ↑ ↓ là một cụm — khi hàng chật, nút chính xuống dòng riêng, cụm không bị xé. */}
                    <span className="hv-s6-row-icons">
                      {moreMenu(row, label)}
                      <Button variant="ghost" size="sm" aria-label={t("machines.moveUpAria", { label })} icon={<ArrowUp size={13} aria-hidden="true" />}
                        disabled={index === 0} onClick={() => props.onSetOrder(moveRow(drawn, props.order, row.key, -1))} />
                      <Button variant="ghost" size="sm" aria-label={t("machines.moveDownAria", { label })} icon={<ArrowDown size={13} aria-hidden="true" />}
                        disabled={index === drawn.length - 1} onClick={() => props.onSetOrder(moveRow(drawn, props.order, row.key, 1))} />
                    </span>
                  </span>
                </div></td>
                <td className="hv-s6-td-panes">{panesCell(row)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {/* Dưới 560 px cùng các hàng đó là kit Row (CSS ẩn bảng, không render lại dữ liệu khác). */}
      <div className="hv-s6-rows">
        {drawn.map((row) => {
          const label = labelOf(row);
          const health = rowHealth(row);
          const primary = primaryOf(row);
          const hidden = tableRowHidden(row, props.hidden);
          const nodeId = row.kind === "node" ? row.node.id : null;
          return (
            <Row
              key={row.key}
              state={HEALTH_ROW_STATE[health]}
              label={label}
              meta={[t(HEALTH_KEY[health]), row.kind === "node" ? sizeOf(row.node) : null].filter(Boolean).join(" · ")}
              onPick={primary?.onSelect}
              actions={<>
                {props.onOpenMachine && nodeId && (
                  <RowAction testId="s6-row-detail" label={t("explorer4.openDetails")} icon={<Info size={13} aria-hidden="true" />} onSelect={() => props.onOpenMachine?.(nodeId)} />
                )}
                {primary && <RowAction testId="s6-row-open" label={primary.label} icon={<ArrowUpRight size={13} aria-hidden="true" />} onSelect={primary.onSelect} />}
                {!isPinnedRow(row) && (
                  <RowAction testId="s6-row-hide" label={hidden ? t("machines.showLabel") : t("machines.hide")}
                    icon={hidden ? <Eye size={13} aria-hidden="true" /> : <EyeOff size={13} aria-hidden="true" />}
                    onSelect={() => props.onToggleHidden(row.key)} />
                )}
              </>}
            />
          );
        })}
      </div>
      {/* Thêm máy herdr-core qua SSH: máy mới hiện thành một hàng ngay trong bảng trên. */}
      {hcOnline && (
        <p className="hv-s6-note" data-testid="s6-fleet-add">
          <Button variant="secondary" size="sm" icon={<Plus size={14} aria-hidden="true" />} disabled={!writable}
            title={writable ? t("machines.addSshHint") : writeGate.reason} onClick={() => setRequest({ mode: "add" })}>{t("machines.addSsh")}</Button>{" "}
          {t("machines.fleetInTable")}
          {!writable && writeGate.reason ? ` ${t("machines.gateUnavailable", { reason: writeGate.reason })}` : ""}
        </p>
      )}
      {/* The dialog talks to the host whose machine it is about (Đợt 5), never to the one on screen by accident. */}
      {dialog && (
        <HostProvider host={dialog.host}>
          <MachineDialog request={dialog.request} onClose={() => setDialog(null)} onDone={reload} />
        </HostProvider>
      )}
      {/* Máy SSH của Herdr TUI (`herdr machine list`): danh sách riêng của Herdr, không phải fleet hc ở bảng trên. */}
      <HerdrMachinesSection />
    </>
  );
}

/** Ba cột của bảng, mỗi cột là một `<th scope="col">` thật (Access, §2.7). */
function HostHead() {
  const { t } = useT();
  return (
    <tr>
      <th scope="col">{t("machines.col.name")}</th>
      <th scope="col">{t("machines.col.status")}</th>
      <th scope="col">{t("machines.col.panes")}</th>
    </tr>
  );
}

export { HostHead };
