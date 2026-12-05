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
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Laptop, RefreshCw, Unplug } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { toast } from "@/components/kit";
import { readHerdrMachines, HERDR_MACHINE_METHOD, type HerdrMachine } from "@/lib/protocol/herdr-machines";
import { useHost, useSession } from "@/lib/client/hosts";
import { herdrMachinesNote, herdrMachinesNotice, type HerdrMachinesNote, type HerdrMachinesNotice } from "@/lib/client/herdr-machines-state";
import { useT, type Translator } from "@/lib/i18n";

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

const stateOf = (machine: HerdrMachine): { tone: "success" | "danger" | "warning" | "neutral"; label: string } => {
  if (!machine.enabled) return { tone: "neutral", label: "disabled" };
  if (machine.status === "reachable") return { tone: "success", label: "reachable" };
  if (machine.status === "unreachable") return { tone: "danger", label: "unreachable" };
  // Herdr could not finish the check (its word is `error`) — a different fact from "not reachable".
  if (machine.status === "error") return { tone: "warning", label: "check failed" };
  return { tone: "neutral", label: "not checked" };
};

/** Herdr's reason for a failed check, in Herdr's words. Why it failed is not ours to guess: the same
 *  "Connection closed by UNKNOWN port 65535" covered a unit without an ssh-agent (04/12, morning) and a
 *  tunnel ProxyCommand started on Node 18 (04/12, evening). */
const reasonOf = (machine: HerdrMachine): string | null => machine.error;

export function HerdrMachinesSection() {
  const { t } = useT();
  const { machines, error, reload, note, notice, tuiOnline } = useHerdrMachines();
  const countText = noticeText(t, notice);
  const confirmed = notice.key === "herdr.notice.count";
  const copy = (machine: HerdrMachine): void => {
    const clipboard = globalThis.navigator?.clipboard;
    if (!clipboard) { toast({ tone: "warning", message: "Copy failed — the clipboard is not available here." }); return; }
    clipboard.writeText(herdrMachineCommand(machine)).then(
      () => toast({ tone: "ok", message: `Copied: ${herdrMachineCommand(machine)}` }),
      () => toast({ tone: "warning", message: "Copy failed — the clipboard refused." }),
    );
  };
  // Hidden only when the bridge answered and Herdr has no machine: the user has not "lost" one — there is
  // none. While the session connects, or the Herdr TUI backend is offline, the section stays and says so.
  if (note === "hidden") return null;
  return (
    <section className="hv-s6-note" aria-label={t("fleet.herdrMachines")} data-testid="s6-herdr-machines" data-count={confirmed ? notice.n : "unconfirmed"}>
      <p className="m-0 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-(--aui-muted)">
        <span className="flex items-center gap-1.5"><Laptop size={13} aria-hidden="true" className="shrink-0" /><span>{t("fleet.herdrMachines")}</span></span>
        <span>— saved SSH machines of this Herdr (<code>herdr machine list</code>).</span>{" "}
        <span className={note === "ready" ? "whitespace-nowrap" : undefined} data-testid="s6-herdr-machines-count">{countText}</span>
        <Button variant="ghost" size="sm" icon={<RefreshCw size={12} aria-hidden="true" />} aria-label="Refresh Herdr machines" onClick={reload} disabled={!tuiOnline} />
      </p>
      {error && (
        <p className="m-0 flex items-center gap-1.5 text-xs" role="status" data-testid="s6-herdr-machines-error">
          <Unplug size={12} aria-hidden="true" className="shrink-0" /> <span>Could not read Herdr's machines: {error}</span>
        </p>
      )}
      {machines.length > 0 && (
        <ul className="m-0 list-none p-0 flex flex-col gap-1" data-testid="s6-herdr-machine-list">
          {machines.map((machine) => {
            const state = stateOf(machine);
            return (
              <li key={machine.id} className="flex items-center gap-2 text-xs" data-testid="s6-herdr-machine" data-machine-id={machine.id} data-reachable={machine.status ?? "unknown"}>
                <Laptop size={13} aria-hidden="true" className="shrink-0" />
                <span className="font-medium">{machine.label}</span>
                <span className="text-(--aui-muted)">{machine.target}</span>
                <Badge size="sm" tone={state.tone}>{state.label}</Badge>
                <Button variant="secondary" size="sm" icon={<Copy size={12} aria-hidden="true" />} onClick={() => copy(machine)}
                  title={`${herdrMachineCommand(machine)}${machine.error ? ` — ${machine.error}` : ""}`}>
                  Copy
                </Button>
                {reasonOf(machine) && <span className="text-(--aui-muted)" role="status">{reasonOf(machine)}</span>}
              </li>
            );
          })}
        </ul>
      )}
      <p className="m-0 flex items-center gap-1.5 text-xs text-(--aui-muted)">
        <Check size={12} aria-hidden="true" className="shrink-0" /> Terminals on these machines open in Herdr TUI; the web view lists them only.
      </p>
    </section>
  );
}
