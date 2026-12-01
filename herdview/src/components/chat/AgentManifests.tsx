/*
 * F27, the part with a source: the agent manifests the Herdr TUI reports.
 *
 * `server.agent_manifests` (Herdr 0.9.5, protocol 22, read, no params) answers with
 * `{type:"agent_manifest_status", manifests: AgentManifestInfo[]}`: each row names an agent, the file its
 * definition came from, that file's kind and whether a local override shadows a remote one, and
 * optionally the manifest update that was applied last — nothing about the machine's own PATH.
 *
 * That is why this panel answers "installed on this machine" with a fixed sentence instead of a table
 * column: Herdr does not probe for installed commands, so F27's install/login/config guidance has no
 * source here and is not invented. herdr-core has no such method at all, so a host whose Herdr TUI is
 * not connected says so (the two-backend availability rule) instead of showing an empty table.
 */
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import { Button } from "@confluence/components/button/index";
import { Dialog } from "@confluence/components/dialog/index";
import type { AgentManifestInfo } from "@/lib/model.ts";
import { session, useSession } from "@/lib/client/session.ts";
import type { Hello } from "@/lib/protocol/hv.ts";
import "@/styles/s7.css";

/** F27's reviewed sentence. Herdr reports manifest versions, never a probe of what is installed. */
export const INSTALLED_NOTE = "Đã cài trên máy này: chưa kiểm được";
/** The same fact, phrased for the English UI around it. */
export const INSTALLED_NOTE_EN = "Installed on this machine: not checkable here (Herdr reports manifests, not a PATH probe).";

export type ManifestAvailability = { ok: true } | { ok: false; reason: string; detail: string };

/**
 * Whether the manifests can be read at all. The method is Herdr's, so a host with no online Herdr TUI
 * (herdr-core only, or a TUI that is offline) has no source; that is stated, not shimmed over.
 */
export function manifestAvailability(hello: Hello | null, connection: string): ManifestAvailability {
  if (connection !== "online" || hello === null) return { ok: false, reason: "Not connected", detail: "Connect to the host to read its Herdr agent manifests." };
  const tui = hello.backends.find((backend) => backend.backend === "tui");
  if (!tui || !tui.online) return { ok: false, reason: "Herdr TUI không nối", detail: "Herdr TUI is not connected: herdr-core has no agent manifests to report." };
  return { ok: true };
}

/**
 * A manifest's state in one word, from the fields Herdr actually sends. A local file that shadows the
 * remote one is the structural fact, so it is named before the warning text that accompanies it (the
 * warning has its own column and is never hidden).
 */
export function manifestUpdateWord(manifest: AgentManifestInfo): string {
  if (manifest.remoteUpdateError) return "update failed";
  if (manifest.localOverrideShadowingRemote) return "local override";
  if (manifest.warning) return "warning";
  if (manifest.remoteUpdateResult) return manifest.remoteUpdateResult;
  return "—";
}

function ManifestTable({ manifests }: { manifests: readonly AgentManifestInfo[] }) {
  return (
    <table className="hv-s7-table" aria-label="Herdr agent manifests">
      <thead>
        <tr>
          <th scope="col">Agent</th>
          <th scope="col">Version</th>
          <th scope="col">Source</th>
          <th scope="col">State</th>
          <th scope="col">Warning</th>
        </tr>
      </thead>
      <tbody>
        {manifests.map((manifest) => (
          <tr key={`${manifest.agent}:${manifest.source}`} data-agent={manifest.agent}>
            <td>{manifest.agent}</td>
            <td>{manifest.activeVersion ?? "—"}</td>
            <td>
              <code title={manifest.source}>{manifest.sourceKind}</code>
            </td>
            <td>{manifestUpdateWord(manifest)}</td>
            <td className={manifest.warning || manifest.remoteUpdateError ? "hv-s7-warning" : undefined}>
              {manifest.warning ?? manifest.remoteUpdateError ?? "—"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The panel itself: the table, the read time, and a re-read the person asks for. */
export function AgentManifests() {
  const { hello, status, agentManifests, inventory, snapshotAt } = useSession();
  const { rows, at: agentManifestsAt, error: agentManifestsError } = agentManifests;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const availability = manifestAvailability(hello, status);
  // One read per confirmed inventory, and only while this panel is on screen: the dock never asks for
  // it in the background, so a page that does not look at manifests sends no such RPC at all.
  useEffect(() => {
    if (!availability.ok || agentManifests.forSnapshot === snapshotAt || snapshotAt === null) return;
    if (inventory.tui !== "current") return;
    void session.refreshAgentManifests();
  }, [availability.ok, agentManifests.forSnapshot, snapshotAt, inventory.tui]);
  const recheck = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await session.refreshAgentManifests();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : String(thrown));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="hv-s7-panel" data-testid="s7-manifests">
      <div className="hv-s7-row">
        <span className="hv-s7-row__label">Agent manifests</span>
        {availability.ok && (
          <Badge size="sm" tone={inventory.tui === "current" ? "success" : "neutral"}>
            {inventory.tui === "current" ? "current" : inventory.tui}
          </Badge>
        )}
        {agentManifestsAt !== null && (
          <span className="hv-s7-note">read {new Date(agentManifestsAt).toLocaleTimeString()}</span>
        )}
        <Button
          size="sm"
          variant="secondary"
          className="ml-auto"
          loading={busy}
          disabled={!availability.ok || status !== "online"}
          icon={<RefreshCw className="size-3" aria-hidden="true" />}
          onClick={() => void recheck()}
        >
          Check again
        </Button>
      </div>
      {!availability.ok ? (
        <p className="hv-s7-note" data-testid="s7-manifests-unavailable">
          <strong>{availability.reason}.</strong> {availability.detail}
        </p>
      ) : rows.length === 0 ? (
        <p className="hv-s7-note" data-testid="s7-manifests-empty">
          {agentManifestsError
            ? `Herdr did not answer the manifest read: ${agentManifestsError}`
            : agentManifestsAt === null
              ? "Reading Herdr's agent manifests…"
              : "Herdr reports no agent manifests."}
        </p>
      ) : (
        <ManifestTable manifests={rows} />
      )}
      {error && <p className="hv-s7-error" role="alert">{error}</p>}
      {/* UX3: the fixed vi+en sentences fold to one truncated line with a "more" affordance; the
          full text stays in the DOM under the same testid. */}
      <details className="hv-s7-fold" data-testid="s7-manifests-installed">
        <summary className="hv-s7-fold__summary">
          <span className="hv-s7-fold__line">{INSTALLED_NOTE}</span>
        </summary>
        <p className="hv-s7-note">{INSTALLED_NOTE}</p>
        <p className="hv-s7-note" lang="en">{INSTALLED_NOTE_EN}</p>
      </details>
    </div>
  );
}

/** The dock's entry point: a count of the manifests Herdr knows, and a dialog with the table. */
export function AgentManifestsButton() {
  const { hello, status, agentManifests } = useSession();
  const rows = agentManifests.rows;
  const [open, setOpen] = useState(false);
  const availability = manifestAvailability(hello, status);
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-haspopup="dialog"
        aria-label="Agent manifests"
        onClick={() => setOpen(true)}
      >
        {availability.ok ? `Agent manifests${rows.length ? ` (${rows.length})` : ""}` : "Agent manifests"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Herdr agent manifests" description="Which agent definitions this Herdr knows, and the versions it reports." size="lg">
        <AgentManifests />
      </Dialog>
    </>
  );
}
