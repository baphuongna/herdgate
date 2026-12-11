/* Text of the host-health table: the cells of a probe or queue row and the one-line note of an empty row. */
import { gateHostOf } from "@/lib/client/cloudHosts";
import type { MessageKey, Translator } from "@/lib/i18n";
import { WINDOW_LABEL, type HealthRow, type ProbeRow, type QueueRow } from "@/ui/machines/health-model";

type Translate = Translator["t"];
type Lang = Translator["lang"];

const PROBE_KEY: Record<ProbeRow["probeKind"], MessageKey> = {
  rpc: "ux.ops.probe.rpc", "backend.status": "ux.ops.probe.backend.status", "gate.hello": "ux.ops.probe.gate.hello", "device.rpc": "ux.ops.probe.device.rpc",
};
const FAMILY_KEY: Record<string, MessageKey> = {
  terminal: "ux.ops.family.terminal", pane: "ux.ops.family.pane", workspace: "ux.ops.family.workspace", tab: "ux.ops.family.tab",
  machine: "ux.ops.family.machine", agent: "ux.ops.family.agent", file: "ux.ops.family.file", server: "ux.ops.family.server",
  doc: "ux.ops.family.doc", worktree: "ux.ops.family.worktree", templates: "ux.ops.family.templates", session: "ux.ops.family.session",
  layout: "ux.ops.family.layout", other: "ux.ops.family.other",
};
export const COLS: readonly MessageKey[] = ["ux.ops.col.source", "ux.ops.col.subject", "ux.ops.col.state", "ux.ops.col.failed", "ux.ops.col.latency", "ux.ops.col.at"];

export const timeOf = (iso: string, lang: Lang): string =>
  new Intl.DateTimeFormat(lang === "vi" ? "vi-VN" : "en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso));

const sideLabel = (t: Translate, source: "adapter" | "browser"): string => t(source === "adapter" ? "ux.ops.layer.adapter" : "ux.ops.source.browser");

const rowStateLabel = (t: Translate, row: { state: "current" | "stale" | "few" | "none" }): string =>
  row.state === "few" ? t("ux.ops.few", { n: (row as ProbeRow).n }) : row.state === "stale" ? t("ux.ops.stale") : t("ux.ops.state.current");

function probeCells(t: Translate, lang: Lang, row: ProbeRow): string[] {
  const family = row.family ? FAMILY_KEY[row.family] : undefined;
  const subject = row.gate ? `${t("ux.ops.layer.gate")} ${gateHostOf(row.gate)}` : [row.backend, family ? t(family) : null].filter(Boolean).join(" · ");
  const percentiles = [
    row.p50Ms === null ? null : `${t("ux.ops.p50")} ${row.p50Ms} ms`,
    row.p95Ms === null ? null : `${t("ux.ops.p95")} ${row.p95Ms} ms`,
  ];
  const latency = percentiles.filter(Boolean).join(" · ") || "—";
  const title = t("ux.ops.latency", { kind: t(PROBE_KEY[row.probeKind]), n: row.n, period: WINDOW_LABEL });
  return [
    `${title} · ${sideLabel(t, row.source)}`, subject, rowStateLabel(t, row),
    row.failed > 0 ? t("ux.ops.failed", { n: row.failed }) : "—", latency,
    t("ux.ops.lastAt", { time: timeOf(row.observedAt, lang) }),
  ];
}

function queueCells(t: Translate, lang: Lang, row: QueueRow): string[] {
  const ceiling = row.max === null ? t("ux.ops.queue.uncapped") : t("ux.ops.queue.max", { max: row.max });
  return [
    t("ux.ops.queue", { kind: t(`ux.ops.queuekind.${row.queueKind}`), count: row.depth }),
    `${t("ux.ops.queue.subject")} · ${ceiling}`, rowStateLabel(t, row), sideLabel(t, row.source), "—",
    t("ux.ops.lastAt", { time: timeOf(row.observedAt, lang) }),
  ];
}

/** The six cells of a measured row; null for the rows that are one line of text. */
export function healthCells(t: Translate, lang: Lang, row: HealthRow): string[] | null {
  if (row.kind === "probe") return probeCells(t, lang, row);
  return row.kind === "queue" ? queueCells(t, lang, row) : null;
}

/** The one-line note of a row that has no measurements. */
export function healthLine(t: Translate, row: HealthRow): string {
  if (row.kind === "none") return `${t("ux.ops.noSample")} (${sideLabel(t, row.source as "adapter" | "browser")})`;
  return row.kind === "emptyWindow" ? t("ux.ops.noneInWindow", { period: WINDOW_LABEL }) : t("ux.ops.quota.none");
}
