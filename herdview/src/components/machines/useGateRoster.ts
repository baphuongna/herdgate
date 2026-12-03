/*
 * Đọc roster host của mỗi Gate mà trình duyệt này có device (đợt 4c). Mỗi Gate dò bằng một device đã
 * lưu, lúc màn mở, mỗi `REFRESH_MS`, và khi người dùng bấm "Kiểm tra lại". Secret chỉ được nạp ngay
 * lúc dò (`savedDevice`) rồi bỏ đi; component chỉ giữ kết quả (tên host, online, thời điểm).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { browserCredentialStorage } from "@/lib/client/cloudCredentials";
import { savedDevice, type SavedHost } from "@/lib/client/cloudHosts";
import { probeGate, type GateProbe } from "@/lib/client/gateRoster";

/** Presence của host khác không tự đến (Gate chỉ đẩy presence của room mình), nên dò lại định kỳ. */
const REFRESH_MS = 60_000;

/**
 * Kết quả dò gần nhất của mọi hook đang gắn, đọc được mà không cần dò riêng (palette dùng để gọi host
 * đang kết nối đúng bằng tên mà bảng Machines hiển thị). Hook ghi vào đây mỗi lần có kết quả; không
 * hook nào gắn thì giá trị cũ vẫn còn, và không có gì dò thêm.
 */
const rosterListeners = new Set<() => void>();
let rosterProbes: readonly GateProbe[] = [];
export const gateRosterStore = {
  get: (): readonly GateProbe[] => rosterProbes,
  subscribe: (listener: () => void): (() => void) => { rosterListeners.add(listener); return () => { rosterListeners.delete(listener); }; },
};
const publish = (probes: readonly GateProbe[]): void => {
  rosterProbes = probes;
  for (const listener of rosterListeners) listener();
};

/** Một device cho mỗi Gate: device scope `act` trước, vì nó chắc chắn còn được Gate nhận. */
function probeTargets(saved: readonly SavedHost[]): SavedHost[] {
  const byGate = new Map<string, SavedHost>();
  for (const host of saved) {
    const current = byGate.get(host.gate);
    if (!current || (current.scope !== "act" && host.scope === "act")) byGate.set(host.gate, host);
  }
  return [...byGate.values()];
}

export interface GateRosterState {
  probes: GateProbe[];
  checking: boolean;
  /** Dò lại mọi Gate ngay; trả về khi xong (không bao giờ ném lỗi). */
  refresh: () => Promise<void>;
}

export function useGateRoster(saved: readonly SavedHost[]): GateRosterState {
  const [probes, setProbes] = useState<GateProbe[]>([]);
  const [checking, setChecking] = useState(false);
  const targets = useMemo(() => probeTargets(saved), [saved]);
  // Khoá theo danh sách Gate + device: không dò lại chỉ vì `saved` được đọc lại với cùng nội dung.
  const signature = targets.map((host) => `${host.gate}|${host.deviceId}`).join("\n");
  const latest = useRef(0);

  const refresh = useCallback(async (): Promise<void> => {
    const run = ++latest.current;
    if (targets.length === 0) {
      setProbes([]);
      publish([]);
      return;
    }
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
      // Một lần dò cũ về muộn không đè kết quả mới hơn.
      if (run === latest.current) { setProbes(results); publish(results); }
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
