/*
 * Vòng 4 (§13.3): trang chi tiết một máy — Machines view không còn là bảng phẳng thứ hai.
 * Tình trạng, địa chỉ, backend/phiên bản, số space & terminal, thiết bị, và các hành động
 * Kết nối / Ngắt / Làm mới / Quên (mỗi hành động làm mất trạng thái đều qua ConfirmDialog).
 */
import { useMemo, useState } from "react";
import { ArrowLeft, PlugZap, RefreshCw, Trash2, Unplug } from "lucide-react";
import { ConfirmDialog, Empty, Row, toast } from "@/components/kit";
import { HostProvider, type HostId } from "@/lib/client/hosts";
import { hostKey, paneConfirmed } from "@/lib/client/machines";
import { findMachineNode, type MachineNode, type SpaceNode } from "@/lib/client/explorer-model";
import { useT, type Translator } from "@/lib/i18n";
import { MachineDetail } from "@/components/machines/MachineDetail";
import { FleetHealth } from "@/components/machines/FleetHealth";
import { useHostHealth } from "@/components/machines/useHostHealth";
import { OfflineBanner, TerminalList } from "@/components/explorer/MachineBody";
import { KIND_WORD, STATE_WORD, machineLabel, paneRowState, relativeAge } from "@/components/explorer/labels";
import { connectSaved, disconnectHost, forgetSaved, retryHost, useMachineSources } from "@/components/explorer/useMachineSources";
import "@/styles/explorer4.css";

/** Quá ngưỡng này trang gợi ý lọc trong Workbench (minh hoạ "crowded"). */
const CROWDED_TERMINALS = 40;

type Pending = "connect" | "disconnect" | "forget";

export interface MachinePageProps {
  machineId: string;
  onOpenPane: (key: string) => void;
  /** Đợt 5: a pane of the machine's own host, whichever host is on screen. */
  onOpenPaneAt?: (host: HostId, key: string) => void;
  onBack?: () => void;
  onOpenWorkbench?: () => void;
}

export function MachinePage({ machineId, onOpenPane, onOpenPaneAt, onBack, onOpenWorkbench }: MachinePageProps) {
  const { t } = useT();
  // Đợt 5: every host's nodes; this page is about one machine, on its own host's session.
  const { active, hosts, saved, nodes } = useMachineSources();
  const node = findMachineNode(nodes, machineId);
  // Máy của host nào thì session của host đó (host đang hiện khi trang không thuộc host nào).
  const pageHost = (node?.hostId ? hosts.find((item) => item.host.id === node.hostId) : null) ?? hosts.find((item) => item.host.active) ?? hosts[0]!;
  const session = pageHost.host;
  const sessionState = pageHost.state;
  const state = sessionState;
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // O8-2: the health of the page's host by source, read when the section mounts and on "Check again" — only for a host's own page.
  const health = useHostHealth(session, { enabled: node?.kind === "herdr" });

  const back = onBack && (
    <button type="button" className="hv-x4-link hv-x4-page__back" onClick={onBack} data-testid="x4-detail-back">
      <ArrowLeft className="size-3.5" aria-hidden="true" /> {t("explorer4.detail.back")}
    </button>
  );
  if (!node) {
    return (
      <section className="hv-x4-page" aria-label={t("machinesTitle")} data-testid="x4-detail">
        {back}
        <Empty art="nothing" message={t("explorer4.detail.notFound")} testId="x4-detail-missing" />
      </section>
    );
  }

  const label = machineLabel(node, t);
  const run = async (work: () => Promise<unknown> | unknown): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(t("explorer4.detail.failed", { error: message }));
      throw err;
    } finally {
      setBusy(false);
    }
  };
  const gone = (): void => { toast({ tone: "warning", message: t("explorer4.deviceGone") }); };

  const confirm = async (): Promise<void> => {
    if (pending === "connect" && node.saved) {
      if (connectSaved(node.saved) === "gone") gone();
    } else if (pending === "disconnect") {
      disconnectHost(session);
    } else if (pending === "forget") {
      if (node.kind === "fleet" && node.fleetName) await run(() => session.removeMachine(node.fleetName!));
      else if (node.saved) {
        if (node.kind === "herdr") disconnectHost(session);
        forgetSaved(node.saved, hostKey(node.saved));
        onBack?.();
      }
    }
    setPending(null);
  };

  const refresh = (): void => {
    if (node.kind === "herdr" && node.state === "offline") {
      if (retryHost(session) === "gone") gone();
      return;
    }
    if (node.kind === "fleet" && node.fleetName) { void run(() => session.connectMachine(node.fleetName!)).catch(() => {}); return; }
    void run(() => session.refresh()).catch(() => {});
  };
  const openPane = (key: string): void => (node.hostId && node.hostId !== hosts.find((item) => item.host.active)?.host.id && onOpenPaneAt
    ? onOpenPaneAt(node.hostId, key) : onOpenPane(key));

  const live = state.status === "online";
  const canForget = (node.kind === "fleet" && live && session.canAct) || node.saved !== null;
  const canRefresh = node.kind === "herdr" ? node.state !== "connecting" : node.kind === "fleet" ? live && session.canAct : false;
  const devices = deviceRows(node, saved, pageHost.active.identity);
  const allTerminals = node.terminals.length + node.spaces.reduce((sum, space) => sum + space.panes.length, 0);

  return (
    <section className="hv-x4-page" aria-label={t("explorer4.detail.openDetail", { name: label })} data-testid="x4-detail" data-state={node.state}>
      {back}
      <header className="hv-x4-page__head">
        <span className="hv-x4-dot" data-state={node.state} role="img" aria-label={t(STATE_WORD[node.state])} />
        <h1 className="hv-x4-page__title">{label}</h1>
        <span className="hv-x4-page__kind">{t(KIND_WORD[node.kind])}</span>
        <div className="hv-x4-page__actions">
          {node.kind === "saved" && (
            <button type="button" className="hv-x4-button" data-tone="primary" disabled={busy} onClick={() => setPending("connect")} data-testid="x4-detail-connect">
              <PlugZap className="size-3.5" aria-hidden="true" /> {t("explorer4.connect")}
            </button>
          )}
          {node.kind === "herdr" && (
            <button type="button" className="hv-x4-button" disabled={busy} onClick={() => setPending("disconnect")} data-testid="x4-detail-disconnect">
              <Unplug className="size-3.5" aria-hidden="true" /> {t("explorer4.detail.disconnect")}
            </button>
          )}
          <button type="button" className="hv-x4-button" disabled={busy || !canRefresh} onClick={refresh}
            title={canRefresh ? undefined : t("explorer4.detail.uiOnly")} data-testid="x4-detail-refresh">
            <RefreshCw className="size-3.5" aria-hidden="true" /> {node.kind === "herdr" && node.state === "offline" ? t("explorer4.retry") : t("explorer4.detail.refresh")}
          </button>
          <button type="button" className="hv-x4-button" data-tone="danger" disabled={busy || !canForget} onClick={() => setPending("forget")}
            title={canForget ? undefined : t("explorer4.detail.uiOnly")} data-testid="x4-detail-forget">
            <Trash2 className="size-3.5" aria-hidden="true" /> {t("explorer4.detail.forget")}
          </button>
        </div>
      </header>

      {node.kind === "herdr" && node.state !== "online" && (
        <OfflineBanner connecting={node.state === "connecting"} onRetry={node.state === "offline" ? refresh : undefined} />
      )}
      {error && <p role="alert" className="hv-x4-page__error">{error}</p>}

      <Facts node={node} scope={node.kind === "herdr" ? pageHost.active.scope : node.saved?.scope ?? null} t={t} />

      {/* O8-2 (design Operate §3.3): one host's health by source — Gate → adapter → hc/TUI, each with its own mark, then its samples as text. */}
      {node.kind === "herdr" && (
        <div className="hv-x4-section" data-testid="x4-detail-health">
          <FleetHealth target={session.id} hostName={label} layers={health.layers} rows={health.rows}
            availability={{ state: health.state, reading: health.reading, readError: health.readError }} onCheck={health.check} />
        </div>
      )}

      {node.spaces.length > 0 && (
        <div className="hv-x4-section" data-last-known={node.lastKnown || undefined}>
          <h2 className="hv-x4-section__title">{t("explorer4.detail.spaces")}</h2>
          <SpaceList spaces={node.spaces} openable={!node.lastKnown} onOpen={openPane} />
        </div>
      )}
      {node.terminals.length > 0 && (
        <div className="hv-x4-section">
          <h2 className="hv-x4-section__title">{t("explorer4.detail.terminals")}</h2>
          {allTerminals > CROWDED_TERMINALS && (
            <Empty art="crowded" message={t("explorer4.detail.crowded", { n: allTerminals })} testId="x4-detail-crowded"
              action={onOpenWorkbench && <button type="button" className="hv-x4-button" onClick={onOpenWorkbench}>{t("openWorkbench")}</button>} />
          )}
          <TerminalList leaves={node.terminals} selected={session.active ? state.selected : null} dimmed={node.lastKnown} onOpen={openPane}
            canOpen={(key) => { const pane = session.terminal(key); return pane !== null && paneConfirmed(session.state, pane); }} />
        </div>
      )}
      {node.kind === "herdr" && node.state === "offline" && allTerminals === 0 && (
        <Empty art="offline" message={t("explorer4.offlineTitle")} text={t("explorer4.offlineBody")} testId="x4-detail-offline" />
      )}

      {node.kind !== "fleet" && (
        <div className="hv-x4-section">
          <h2 className="hv-x4-section__title">{t("explorer4.detail.devices")}</h2>
          {devices.length === 0 ? <p className="hv-x4-note">{t("explorer4.detail.devicesNone")}</p> : (
            <div className="hv-x4-terminals">
              {devices.map((device) => (
                <Row key={device.key} label={device.name} meta={[t("explorer4.detail.scope", { scope: device.scope }), device.current ? t("explorer4.detail.thisDevice") : null].filter(Boolean).join(" · ")} />
              ))}
            </div>
          )}
        </div>
      )}
      {/* herdr-core's own fleet (machine.add/connect/rename/rm) stays the S6c dialog, launched from its host. */}
      {node.kind === "herdr" && live && <HostProvider host={session}><MachineDetail /></HostProvider>}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title={pending === "connect" ? t("explorer4.connectTitle", { name: label })
          : pending === "disconnect" ? t("explorer4.detail.disconnectTitle", { name: label })
          : t("explorer4.detail.forgetTitle", { name: label })}
        description={pending === "connect" ? t("explorer4.connectBody")
          : pending === "disconnect" ? t("explorer4.detail.disconnectBody")
          : node.kind === "fleet" ? t("explorer4.detail.forgetFleetBody") : t("explorer4.detail.forgetBody")}
        confirmLabel={pending === "connect" ? t("explorer4.connect") : pending === "disconnect" ? t("explorer4.detail.disconnect") : t("explorer4.detail.forget")}
        danger={pending === "forget" || pending === "disconnect"}
        onConfirm={confirm}
        testId="x4-detail-confirm"
      />
    </section>
  );
}

function Facts({ node, scope, t }: { node: MachineNode; scope: string | null; t: Translator["t"] }) {
  const status = node.lastSeenAt !== null
    ? `${t(STATE_WORD[node.state])} · ${t("explorer4.detail.lastKnown", { when: relativeAge(node.lastSeenAt, t) })}`
    : t(STATE_WORD[node.state]);
  return (
    <dl className="hv-x4-facts" data-testid="x4-detail-facts">
      <dt>{t("explorer4.detail.status")}</dt>
      <dd>{status}{scope ? ` · ${t("explorer4.detail.scope", { scope })}` : ""}</dd>
      <dt>{t("explorer4.detail.address")}</dt>
      <dd>{node.address ?? "—"}</dd>
      <dt>{t("explorer4.detail.backends")}</dt>
      <dd>{node.versions.length === 0 ? t("explorer4.detail.noBackends")
        : node.versions.map((version) => `${version.backend}${version.detail ? ` ${version.detail}` : ""}`).join(" · ")}</dd>
      <dt>{t("explorer4.detail.spaces")}</dt>
      <dd>{node.summary.spaces}</dd>
      <dt>{t("explorer4.detail.terminals")}</dt>
      <dd>{node.summary.panes}</dd>
      <dt>{t("explorer4.detail.waiting")}</dt>
      <dd>{node.waiting}</dd>
    </dl>
  );
}

function SpaceList({ spaces, openable, onOpen }: { spaces: readonly SpaceNode[]; openable: boolean; onOpen: (key: string) => void }) {
  return (
    <ul className="hv-x4-spaces">
      {spaces.map((space) => (
        <li key={space.id} className="hv-x4-space">
          <span className="hv-x4-space__name">{space.label}</span>
          <span className="hv-x4-space__count">{space.panes.length}</span>
          <div className="hv-x4-space__panes">
            {(space.tabs.length > 0 ? space.tabs.flatMap((tab) => tab.panes.map((pane) => ({ pane, tab: tab.label }))) : space.panes.map((pane) => ({ pane, tab: null as string | null })))
              .map(({ pane, tab }) => (
                <Row key={pane.key} className="hv-x4-leaf" testId="x4-detail-pane" state={paneRowState(pane)}
                  label={tab ? `${tab} › ${pane.label}` : pane.label}
                  aria-disabled={!openable || undefined}
                  onPick={openable ? () => onOpen(pane.key) : undefined} />
              ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Thiết bị đã ghép trên cùng gate với host này (chỉ từ storage của trình duyệt — không đoán). */
function deviceRows(node: MachineNode, saved: ReturnType<typeof useMachineSources>["saved"], currentIdentity: string | null) {
  const gate = node.saved?.gate ?? null;
  if (!gate) return [];
  return saved
    .filter((host) => host.gate === gate)
    .map((host) => ({ key: hostKey(host), name: host.deviceName || host.roomId, scope: host.scope, current: host.deviceId === currentIdentity && node.kind === "herdr" }));
}
