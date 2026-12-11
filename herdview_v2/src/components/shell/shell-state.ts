"use client";

/* Trạng thái và phím toàn cục của ShellFrame, tách ra để khung chỉ còn bố cục. */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { settingsPaletteActions } from "@/components/settings/SettingsLayer";
import { EXPLORER_DEFAULT, EXPLORER_WIDTH_KEY, explorerWidthOf, settingsLink } from "@/lib/client/back-layers";
import { registerPaletteActions } from "@/lib/client/palette-registry";
import { getPref, setPref } from "@/lib/client/prefs";
import { registerScreenPaletteActions } from "./palette-sources";
import { shellKeyOf, shellPaletteActions } from "./shell-model";

export const EXPLORER_OPEN_KEY = "s11.explorerOpen";

/** Phím của terminal (Ctrl+K, tiền tố Ctrl+B) thuộc về terminal: shell không nuốt chúng khi focus đang ở đó. */
const inTerminal = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(`.xterm, [data-testid="workbench-pane-terminal"]`) !== null;

export interface ExplorerState {
  readonly open: boolean;
  readonly width: number;
  readonly toggle: () => void;
  readonly close: () => void;
}

export function useExplorerState(phone: boolean): ExplorerState {
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState(EXPLORER_DEFAULT);
  // Cạnh Explorer đọc sau khi mount (HTML tĩnh không biết pref của thiết bị): rộng thì mở sẵn, điện thoại thì đóng.
  useEffect(() => {
    setWidth(explorerWidthOf(getPref(EXPLORER_WIDTH_KEY, EXPLORER_DEFAULT)));
  }, []);
  // Điện thoại: Explorer là tấm trượt, luôn đóng khi vào và khi qua ngưỡng; pref chỉ của khung rộng.
  useEffect(() => {
    setOpen(phone ? false : getPref(EXPLORER_OPEN_KEY, true));
  }, [phone]);
  const toggle = useCallback(() => {
    setOpen((was) => { if (!phone) setPref(EXPLORER_OPEN_KEY, !was); return !was; });
  }, [phone]);
  const close = useCallback(() => setOpen(false), []);
  return { open, width, toggle, close };
}

/** Đăng ký các nhóm lệnh của palette: "go"/"app" của shell, "agents" (08) và "settings" (09). */
export function useShellPaletteSources(toggleExplorer: () => void, throwTest: () => void): void {
  const router = useRouter();
  useEffect(() => registerPaletteActions("shell", () => shellPaletteActions({
    go: (path) => router.push(path),
    toggleExplorer,
    openSettings: () => { window.location.hash = settingsLink(); },
    throwTest,
  })), [router, toggleExplorer, throwTest]);
  useEffect(() => registerScreenPaletteActions((href) => router.push(href), settingsPaletteActions), [router]);
}

/** Phím tắt toàn cục: mở palette, bật/tắt Explorer, nhảy qua view. */
export function useShellKeys(openPalette: () => void, toggleExplorer: () => void): void {
  const router = useRouter();
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const key = shellKeyOf(event);
      if (!key || inTerminal(event.target)) return;
      event.preventDefault();
      if (key.kind === "palette") openPalette();
      else if (key.kind === "explorer") toggleExplorer();
      else router.push(key.path);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, toggleExplorer, openPalette]);
}
