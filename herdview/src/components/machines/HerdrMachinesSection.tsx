/*
 * Máy SSH của Herdr TUI trong màn Machines (protocol/herdr-machines.ts).
 *
 * Đây là danh sách HERDR tự quản (`herdr machine list`), khác fleet của herdr-core ở bảng trên. Herdview
 * chỉ LIỆT KÊ và nói máy có tới được không — bằng đúng hai lệnh read-only của Herdr. Mở terminal trên
 * máy đó vẫn là việc của Herdr TUI (nó giữ đường hầm SSH riêng; bridge chưa nối vào đường hầm đó), nên
 * hàng này cho nút copy lệnh để mở ngay trong TUI, thay vì một nút "Mở" sẽ không làm gì.
 *
 * Trung thực về trạng thái: `reachable`/`unreachable` là lời của Herdr (`machine status`), không đo
 * lại; `unknown` khi Herdr chưa trả lời. Mục luôn có mặt và nói đang chờ gì (phiên chưa online, bridge
 * không nối được Herdr TUI); chỉ ẩn khi bridge đã trả lời và Herdr không có máy nào (herdr-machines-state.ts).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, Laptop, RefreshCw, Unplug } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Empty, ErrorState, Row, RowAction, Segmented, toast, type RowState } from "@/components/kit";
import { herdrMachineState, herdrMachinesShown, HERDR_MACHINE_FILTERS, type HerdrMachineFilter, type HerdrMachineState } from "@/lib/client/machine-directories";
import { readHerdrMachines, HERDR_MACHINE_METHOD, type HerdrMachine } from "@/lib/protocol/herdr-machines";
import { useHost, useSession } from "@/lib/client/hosts";
import { herdrMachinesNote, herdrMachinesNotice, type HerdrMachinesNote, type HerdrMachinesNotice } from "@/lib/client/herdr-machines-state";
import { useT, type MessageKey, type Translator } from "@/lib/i18n";

export function useHerdrMachines(): { machines: HerdrMachine[]; error: string | null; loading: boolean; reload: () => void; note: HerdrMachinesNote; notice: HerdrMachinesNotice; tuiOnline: boolean } {
  const session = useHost();
  const state = useSession();
  const [machines, setMachines] = useState<HerdrMachine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const tuiOnline = state.status === "online" && !!state.hello?.backends.some((backend) => backend.backend === "tui" && backend.online);
  useEffect(() => {
    // An offline Herdr says nothing about now: the list is cleared rather than left as a stale claim.
    if (!tuiOnline) { setMachines([]); setError(null); return; }
    let alive = true;
    setLoading(true);
    session.rpc("tui", HERDR_MACHINE_METHOD, {})
      .then((result) => { if (alive) { setMachines(readHerdrMachines(result)); setError(null); } })
      .catch((err: unknown) => { if (alive) setError(err instanceof Error ? err.message : String(err)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [tuiOnline, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  // What the section shows is decided in one pure place (measured 04/12: on the public site the session took
  // 5–20 s to come online, and a section rendered only once `tui` was online was simply absent until then).
  const view = { machines: machines.length, error: !!error, loading };
  const note = herdrMachinesNote(state, view);
  return { machines, error, loading, reload, note, notice: herdrMachinesNotice(note, view), tuiOnline };
}

/** The count line in the screen's language: "Máy SSH do Herdr lưu: 4", or "chưa xác nhận" — never a made-up 0. */
export function noticeText(t: Translator["t"], notice: HerdrMachinesNotice): string {
  return notice.key === "herdr.notice.count" ? t("herdr.notice.count", { n: notice.n }) : t(notice.key);
}

/** `herdr --machine <label> …` is Herdr's own way in; the label is what the user named it. */
export const herdrMachineCommand = (machine: Pick<HerdrMachine, "label">): string => `herdr --machine ${machine.label}`;

/** Herdr's word for a machine, drawn: its tone, its dictionary key, and the row's own state glyph. */
const DRAWN: Record<HerdrMachineState, { tone: "success" | "danger" | "warning" | "neutral"; key: MessageKey; row: RowState }> = {
  disabled: { tone: "neutral", key: "herdr.machines.state.disabled", row: "off" },
  reachable: { tone: "success", key: "herdr.machines.state.reachable", row: "running" },
  unreachable: { tone: "danger", key: "herdr.machines.state.unreachable", row: "off" },
  failed: { tone: "warning", key: "herdr.machines.state.failed", row: "waiting" },
  unchecked: { tone: "neutral", key: "herdr.machines.state.unchecked", row: "unknown" },
};
const drawnOf = (machine: HerdrMachine) => DRAWN[herdrMachineState(machine)];

/** Herdr's reason for a failed check, in Herdr's words. Why it failed is not ours to guess: the same
 *  "Connection closed by UNKNOWN port 65535" covered a unit without an ssh-agent (04/12, morning) and a
 *  tunnel ProxyCommand started on Node 18 (04/12, evening). */
const reasonOf = (machine: HerdrMachine): string | null => machine.error;

const FILTER_KEY: Record<HerdrMachineFilter, MessageKey> = {
  all: "herdr.machines.filterAll",
  reachable: "herdr.machines.filterReachable",
  unreachable: "herdr.machines.filterUnreachable",
};

/**
 * The Herdr TUI's own SSH machines, drawn as the integrations directory draws its apps: the title and
 * its count over a hairline, All · Reachable · Not reachable on one bar with a search beside them, then
 * one row per machine whose action copies the `herdr --machine` command.
 *
 * What is Herdr's and what is ours: the reachability word and the reason are Herdr's (`machine status`),
 * quoted; the row's own state glyph is that same fact folded to the kit's vocabulary. The copy action is
 * the only thing this screen does, because opening a terminal on those machines belongs to the TUI.
 */
export function HerdrMachinesSection() {
  const { t } = useT();
  const { machines, error, reload, note, notice, tuiOnline } = useHerdrMachines();
  const countText = noticeText(t, notice);
  const confirmed = notice.key === "herdr.notice.count";
  const [filter, setFilter] = useState<HerdrMachineFilter>("all");
  const [query, setQuery] = useState("");
  const shown = useMemo(() => herdrMachinesShown(machines, filter, query), [machines, filter, query]);
  const copy = (machine: HerdrMachine): void => {
    const clipboard = globalThis.navigator?.clipboard;
    if (!clipboard) { toast({ tone: "warning", message: t("herdr.machines.copyFailed") }); return; }
    clipboard.writeText(herdrMachineCommand(machine)).then(
      () => toast({ tone: "ok", message: t("herdr.machines.copied", { command: herdrMachineCommand(machine) }) }),
      () => toast({ tone: "warning", message: t("herdr.machines.copyRefused") }),
    );
  };
  // Hidden only when the bridge answered and Herdr has no machine: the user has not "lost" one — there is
  // none. While the session connects, or the Herdr TUI backend is offline, the section stays and says so.
  if (note === "hidden") return null;
  const filtering = filter !== "all" || query.trim() !== "";
  // One empty state per reason: a search that matched nothing, then a tab with nothing in it.
  const reason = query.trim() !== ""
    ? { message: t("herdr.machines.noMatch"), text: t("herdr.machines.noMatchText") }
    : filter === "reachable"
      ? { message: t("herdr.machines.noneReachable"), text: t("herdr.machines.noneReachableText") }
      : { message: t("herdr.machines.noneUnreachable"), text: t("herdr.machines.noneUnreachableText") };
  return (
    <section className="hv-s6-note hv-herdrm" aria-label={t("fleet.herdrMachines")} data-testid="s6-herdr-machines" data-count={confirmed ? notice.n : "unconfirmed"}>
      <p className="m-0 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-(--aui-muted)">
        <span className="flex items-center gap-1.5"><Laptop size={13} aria-hidden="true" className="shrink-0" /><span>{t("fleet.herdrMachines")}</span></span>
        <span>— {t("herdr.machines.unit")}.</span>{" "}
        <span className={note === "ready" ? "whitespace-nowrap" : undefined} data-testid="s6-herdr-machines-count">{countText}</span>
        <Button variant="ghost" size="sm" icon={<RefreshCw size={12} aria-hidden="true" />} aria-label="Refresh Herdr machines" onClick={reload} disabled={!tuiOnline} />
      </p>
      {/* A failed read is an error, not a status line: the kit's own `ErrorState` says what failed, why, and
          offers the same re-read the refresh button does. The words move into the dictionary with it. */}
      {error && (
        <ErrorState
          what={t("herdr.machines.readFailed")}
          why={error}
          next={{ label: t("herdr.machines.reread"), onSelect: reload }}
          testId="s6-herdr-machines-error"
        />
      )}
      {machines.length > 0 && (
        <>
          <div className="hv-herdrm__bar">
            <Segmented<HerdrMachineFilter>
              label={t("herdr.machines.filterAria")}
              options={HERDR_MACHINE_FILTERS.map((value) => ({ value, label: t(FILTER_KEY[value]) }))}
              value={filter}
              onChange={setFilter}
              testId="s6-herdr-filter"
            />
            <input type="search" className="hv-pairs__search" value={query} placeholder={t("herdr.machines.search")}
              aria-label={t("herdr.machines.search")} data-testid="s6-herdr-search"
              onChange={(event) => setQuery(event.currentTarget.value)} />
          </div>
          {shown.length === 0 ? (
            <Empty message={reason.message} text={reason.text} testId="s6-herdr-empty"
              {...(query.trim() !== ""
                ? { action: <button type="button" className="hv-s6-link" onClick={() => setQuery("")}>{t("machines.pairs.clearSearch")}</button> }
                : {})} />
          ) : (
            <>
              {filtering && <p className="m-0 text-xs text-(--aui-muted)" data-testid="s6-herdr-shown">{t("machines.pairs.shown", { n: shown.length })}</p>}
              <ul className="hv-herdrm__list" data-testid="s6-herdr-machine-list">
                {shown.map((machine) => {
                  const state = drawnOf(machine);
                  const why = reasonOf(machine);
                  const command = herdrMachineCommand(machine);
                  return (
                    <li key={machine.id} className="hv-herdrm__item" data-testid="s6-herdr-machine" data-machine-id={machine.id} data-reachable={machine.status ?? "unknown"}>
                      <Row
                        label={machine.label}
                        meta={machine.target}
                        state={state.row}
                        onPick={() => copy(machine)}
                        actions={
                          <RowAction label={t("herdr.machines.copy")} icon={<Copy size={12} aria-hidden="true" />} onSelect={() => copy(machine)} title={command} testId="s6-herdr-copy" />
                        }
                        testId="s6-herdr-row"
                        data-command={command}
                        title={`${command}${machine.error ? ` — ${machine.error}` : ""}`}
                      />
                      <p className="hv-herdrm__facts">
                        <Badge size="sm" tone={state.tone}>{t(state.key)}</Badge>
                        <code className="hv-herdrm__cmd">{command}</code>
                        {why && <span className="hv-herdrm__why" role="status">{why}</span>}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      )}
      <p className="m-0 flex items-center gap-1.5 text-xs text-(--aui-muted)">
        <Check size={12} aria-hidden="true" className="shrink-0" /> {t("herdr.machines.footnote")}
      </p>
    </section>
  );
}
