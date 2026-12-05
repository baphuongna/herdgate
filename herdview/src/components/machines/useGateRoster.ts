/*
 * Roster host của mỗi Gate mà trình duyệt này có device (đợt 4c; đợt 5 viết lại nguồn).
 *
 * Đợt 5: host cloud đang sống trong fleet nhận `agents[]` — mọi host của tài khoản, kèm online và
 * tên — trong hello của Gate; `cloudOpener` đăng nó vào `rosterStore` (lib), và Gate gửi lại roster
 * (`{ t: "roster" }`) mỗi khi một room của tài khoản lên/xuống, được tạo/đổi tên/xoá (§14.O.2), nên
 * presence của host chưa pair tự đến trên socket đang sống. Vì vậy hook này chỉ còn dò những Gate mà
 * không device nào của trình duyệt đang sống (không có socket thì không có gì đẩy tới): mỗi Gate một
 * device chưa mở, lúc màn mở, mỗi `REFRESH_MS`, và khi người dùng bấm "Kiểm tra lại". Không dò bằng
 * device đang sống: Gate nhận hai socket cùng một device như một sự thay thế, lần dò sẽ đá ngắt kết
 * nối của fleet.
 *
 * Secret chỉ nạp ngay lúc dò (`savedDevice`) rồi bỏ đi; hook chỉ giữ kết quả (tên host, online, thời điểm).
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { browserCredentialStorage } from "@/lib/client/cloudCredentials";
import { savedDevice, type SavedHost } from "@/lib/client/cloudHosts";
import { probeGate, rosterStore, type GateProbe } from "@/lib/client/gateRoster";
import { useHosts } from "@/lib/client/hosts";

/** Presence của host khác không tự đến khi chưa có host nào của Gate đó sống, nên dò lại định kỳ. */
const REFRESH_MS = 60_000;

/** Mỗi device đang sống trong fleet, khoá `gate\0deviceId` (cùng khoá với hàng của Machines). */
function liveDeviceKeys(fleetHosts: readonly { identity: { gate: string; deviceId: string } | null; state: { status: string } }[]): Set<string> {
  const keys = new Set<string>();
  for (const host of fleetHosts) {
    if (host.identity && host.state.status !== "idle") keys.add(`${host.identity.gate}\u0000${host.identity.deviceId}`);
  }
  return keys;
}

/**
 * Một device cho mỗi Gate chưa có host sống: device scope `act` trước, vì nó chắc chắn còn được Gate
 * nhận. Gate mà mọi device đều sống không cần dò — roster của nó đến từ hello của chính host đó.
 */
function probeTargets(saved: readonly SavedHost[], live: ReadonlySet<string>): SavedHost[] {
  const byGate = new Map<string, SavedHost>();
  for (const host of saved) {
    if (live.has(`${host.gate}\u0000${host.deviceId}`)) continue;
    const current = byGate.get(host.gate);
    if (!current || (current.scope !== "act" && host.scope === "act")) byGate.set(host.gate, host);
  }
  return [...byGate.values()];
}

export interface GateRosterState {
  /** Mọi Gate: roster từ hello của host sống, hoặc lần dò gần nhất của device chưa mở. */
  probes: readonly GateProbe[];
  checking: boolean;
  /** Dò lại mọi Gate chưa có host sống ngay; trả về khi xong (không bao giờ ném lỗi). */
  refresh: () => Promise<void>;
}

export function useGateRoster(saved: readonly SavedHost[]): GateRosterState {
  const fleet = useHosts();
  const probes = useSyncExternalStore(rosterStore.subscribe, rosterStore.get, rosterStore.get);
  const [checking, setChecking] = useState(false);
  const live = useMemo(() => liveDeviceKeys(fleet.hosts), [fleet.hosts]);
  const targets = useMemo(() => probeTargets(saved, live), [saved, live]);
  // Khoá theo danh sách Gate + device: không dò lại chỉ vì `saved` được đọc lại với cùng nội dung.
  const signature = targets.map((host) => `${host.gate}|${host.deviceId}`).join("\n");
  const latest = useRef(0);

  // Gate nào không còn device lưu và không có host sống: mục roster của nó không còn nói về gì cả.
  useEffect(() => {
    const known = new Set([...saved.map((host) => host.gate), ...fleet.hosts.flatMap((host) => host.identity ? [host.identity.gate] : [])]);
    for (const probe of rosterStore.get()) if (!known.has(probe.gate)) rosterStore.drop(probe.gate);
  }, [saved, fleet.hosts]);

  const refresh = useCallback(async (): Promise<void> => {
    const run = ++latest.current;
    if (targets.length === 0) return;
    setChecking(true);
    try {
      const results = await Promise.all(targets.map(async (host): Promise<GateProbe> => {
        const device = savedDevice(host.gate, host.deviceId, browserCredentialStorage());
        if (!device) return { gate: host.gate, ok: false, at: Date.now(), error: "This browser no longer has a device for this Gate." };
        try {
          return await probeGate(device);
        } finally {
          device.discard();
        }
      }));
      // Một lần dò cũ về muộn không đè kết quả mới hơn (mỗi Gate chỉ có một mục trong store).
      if (run === latest.current) for (const result of results) rosterStore.publish(result);
    } finally {
      if (run === latest.current) setChecking(false);
    }
    // `signature` đại diện cho `targets`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      clearInterval(timer);
      latest.current++;
    };
  }, [refresh]);

  return { probes, checking, refresh };
}
