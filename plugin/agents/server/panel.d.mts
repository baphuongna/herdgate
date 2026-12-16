export interface PanelWorker {
  id: string;
  workflowId: string;
  mode?: string;
  role: string;
  status: string;
  paneId?: string;
  tabId?: string;
  workspaceId?: string;
  branch?: string;
  parent?: { paneId: string; tabId?: string; workspaceId?: string };
  request?: { phase: string; interruptRequested?: boolean; retirement?: { phase: string; by?: string; reason?: string; at?: number };
    delivery?: { phase: string; outcome?: string; waiting?: string };
    autoRetire?: { dueAt?: number; waiting?: string; skipped?: string; stopped?: string } } | null;
  attention?: "blocked_too_long" | "request_too_long";
  error?: string;
  errorStage?: string;
  cleanup?: string;
  keep?: boolean;
}

export interface PanelStatus {
  online: boolean;
  workers: PanelWorker[];
  /** Why Herdr could not be asked, when it could not: one bounded, redacted line. */
  errorDetail?: string | null;
}

/** Plain-text panel body: workflows with several members render as one
 *  indented block (committee); single-worker workflows stay flat. */
export function renderStatus(status: PanelStatus): string;
