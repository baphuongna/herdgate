/*
 * Nối hành động palette của màn 08 (Agents) và 09 (Settings) vào registry của shell (ticket 11).
 * Hai ticket kia chỉ xuất dữ liệu thuần; ở đây đổi sang PaletteAction. Chỉ import kiểu, nên node:test chạy được.
 * Chữ luôn là khoá i18n (labelKey), không có tiếng Anh viết cứng.
 */
import type { AgentsPaletteAction } from "@/components/agents/paletteActions";
import { agentsPaletteActions } from "@/components/agents/paletteActions";
import type { SettingsPaletteAction } from "@/components/settings/SettingsLayer";
import { registerPaletteActions, type PaletteAction } from "@/lib/client/palette-registry";

/** Agents: mỗi mục mở một route (phần nằm trong hash, màn Agents tự đọc khi mount). */
export function agentsToPalette(items: readonly AgentsPaletteAction[], go: (href: string) => void): PaletteAction[] {
  return items.map((item) => ({ id: item.id, group: "agents", labelKey: item.labelKey, run: () => go(item.href) }));
}

/** Settings: mỗi mục mở lớp Settings ở đúng phần của nó. */
export function settingsToPalette(items: readonly SettingsPaletteAction[]): PaletteAction[] {
  return items.map((item) => ({ id: item.id, group: "settings", labelKey: item.label, run: item.run }));
}

/** Đăng ký cả hai nguồn; trả về hàm gỡ cả hai (dùng làm cleanup của effect). */
export function registerScreenPaletteActions(go: (href: string) => void, settings: readonly SettingsPaletteAction[]): () => void {
  const offAgents = registerPaletteActions("agents", agentsToPalette(agentsPaletteActions, go));
  const offSettings = registerPaletteActions("settings", settingsToPalette(settings));
  return () => { offAgents(); offSettings(); };
}
