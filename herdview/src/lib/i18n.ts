/*
 * The app shell's own strings (checklist I04): English is the source text, Vietnamese sits beside
 * it in one flat key space. A missing or empty translation is caught by the unit test and by the
 * `Record<MessageKey, string>` type, so a new label cannot ship half-translated.
 *
 * Scope: S8's own components (Settings, Setup guide, error page, shell chrome) read from here.
 * Other components keep their English copy so two slices never rewrite the same string at once.
 */

import { useCallback, useSyncExternalStore } from "react";
import { getPref, setPref, subscribePrefs } from "./client/prefs.ts";

export type Lang = "en" | "vi";
export type LangPref = "system" | Lang;
export const LANGS: readonly Lang[] = ["en", "vi"];
/** localStorage key (prefs.ts adds its own prefix). */
export const LANG_KEY = "s8.lang";

const EN = {
  "app.name": "Herdview",
  "nav.settings": "Settings",
  "settings.title": "Settings",
  "settings.subtitle": "Per-device preferences, stored in this browser only",
  "settings.open": "Open settings",
  "settings.close": "Close settings",
  "settings.back": "Back",
  "settings.search": "Search settings",
  "settings.searchHint": "Try “theme”, “font”, “device”",
  "settings.noMatch": "No settings match “{q}”.",
  "settings.sectionCount": "{n} settings",
  "settings.index": "All settings",

  "section.appearance": "Appearance",
  "section.appearance.desc": "Theme, density and interface size",
  "section.terminal": "Terminal",
  "section.terminal.desc": "Text size and line height for panes",
  "section.alerts": "Alerts",
  "section.alerts.desc": "How waiting panes get your attention",
  "section.keybar": "Key bar",
  "section.keybar.desc": "The quick-keys row above the keyboard",
  "section.machines": "Machines",
  "section.machines.desc": "Hosts this browser has connected to",
  "section.devices": "Paired devices",
  "section.devices.desc": "Device credentials saved by this browser",
  "section.language": "Language",
  "section.language.desc": "Interface language",
  "section.setup": "Setup guide",
  "section.setup.desc": "Step-by-step first-run check",
  "section.data": "Data",
  "section.data.desc": "Export, import or reset preferences",
  "section.about": "About",
  "section.about.desc": "Build, links and diagnostics",

  "theme.label": "Theme",
  "theme.system": "System",
  "theme.light": "Light",
  "theme.dark": "Dark",
  "theme.hint": "System follows your operating system.",
  "density.label": "Density",
  "density.compact": "Compact",
  "density.cozy": "Cozy",
  "density.hint": "Compact trims padding in rails and lists.",
  "uiScale.label": "Interface size",
  "uiScale.hint": "90% to 120%. Terminal panes keep their own font size.",
  "explorerWidth.label": "Explorer width",
  "explorerWidth.hint": "Starting width of the sidebar; dragging the divider still works.",

  "terminal.fontSize": "Terminal font size",
  "terminal.lineHeight": "Line height",
  "terminal.hint": "Read by the terminal slices (pref keys s2.*); this page only stores it.",

  "alerts.waiting": "Highlight panes waiting for you",
  "alerts.sound": "Play a short sound",
  "alerts.hint": "Preferences only: the Agents slice reads s4.* when it ships alerts.",

  "keybar.desc": "Keys are configured where the bar is shown.",
  "keybar.open": "Open the Workbench",

  "machines.desc": "One host at a time. Add or change it from the connection dialog.",
  "machines.open": "Open the host connection",
  "machines.status": "Connection",
  "machines.online": "Connected",
  "machines.offline": "Not connected",

  // UX7 views: the Agents list and the Machines table (SDD 2026-12-01 §2.7).
  "agentsTitle": "Panes waiting on you",
  "agents.empty": "No pane is waiting. Agents lists a pane the moment its own status says so.",
  "agents.row": "{pane}, {workspace}, {state}",
  "agents.open": "Open {pane}",
  "agents.loading": "Reading the last snapshot…",
  "agents.notCurrent": "Not current",
  "machinesTitle": "Machines",
  "unverified": "Unverified",
  "machines.col.name": "Name",
  "machines.col.status": "Status",
  "machines.col.panes": "Panes",
  "machines.empty": "No machine reported.",
  "machines.checkAgain": "Check again",
  "machines.ok": "Checked again just now.",
  "machines.connecting": "Connecting…",
  "machines.needsLogin": "Needs login",
  "machines.unreachable": "Unreachable",
  "machines.connected": "Connected",
  "openWorkbench": "Open Workbench",

  "devices.empty": "No paired device is saved in this browser.",
  "devices.gate": "Gate",
  "devices.name": "Device",
  "devices.id": "ID",
  "devices.forget": "Forget",
  "devices.forgetConfirm": "Forget “{name}”? Revoking the device on the Gate is a separate step.",
  "devices.forgotten": "Forgotten.",
  "devices.hint": "Only local secrets are removed. The Gate keeps its own record until you revoke it there.",
  "devices.stranger": "A device paired elsewhere would show up here; Gate does not send events about it, so Herdview cannot warn about “It's me / Not me”.",

  "lang.label": "Language",
  "lang.system": "Match the browser",
  "lang.hint": "Applies to Settings and shell messages.",

  "data.export": "Export preferences",
  "data.import": "Import preferences",
  "data.reset": "Reset S8 preferences",
  "data.imported": "Imported {n} preference(s).",
  "data.invalid": "That file is not a Herdview preference export.",
  "data.prune": "No sync server exists yet: use this file to carry settings between devices.",
  "data.empty": "No preference has been stored in this browser yet.",
  "data.resetById": "Reset {id}",
  "data.exported": "Export ready; the file downloaded.",

  "palette.import": "Import colour palette…",
  "palette.title": "Colour palette",
  "palette.applied": "Palette “{name}” applied.",
  "palette.invalid": "Palette rejected: {reason}",
  "palette.reset": "Reset palette",
  "palette.hint": "JSON with --aui-* colour tokens only; nothing in it is executed.",

  "setup.title": "Setup guide",
  "setup.desc": "These checks read the live session; nothing is sent to a server.",
  "setup.step.connect": "Connect to a host",
  "setup.step.scope": "Know your scope",
  "setup.step.backend": "Find a backend",
  "setup.step.pane": "Open a pane",
  "setup.done": "Done",
  "setup.pending": "Waiting",
  "setup.failed": "Not ready",
  "setup.skip": "Hide the guide",
  "setup.reopen": "Show the guide",
  "setup.hidden": "The guide stays available here.",
  "setup.readOnly": "Read-only: panes can be watched but not typed into.",
  "setup.act": "Interactive: input is allowed for panes that confirm a live stream.",
  "setup.noBackend": "No backend answered the inventory read.",
  "setup.backendOnline": "{backend} is online.",
  "setup.noPane": "No pane is open yet.",

  "about.version": "Version",
  "about.linkPane": "Deep link to the current pane",
  "about.linkSettings": "Deep link to this settings page",
  "about.copy": "Copy",
  "about.copied": "Copied.",
  "about.testError": "Test the error page",
  "about.testErrorHint": "Throws inside a child component to prove the boundary catches it.",
  "about.build": "Build",
  "about.operator": "Remote operator build",
  "about.web": "Local web build",

  "error.title": "Something went wrong",
  "error.desc": "Herdview hit an error while rendering. Your terminals and host connection are unaffected.",
  "error.detail": "Details",
  "error.retry": "Retry",
  "error.reload": "Reload",
  "error.retryHint": "Retry re-renders the view; Reload fetches a fresh build.",

  "shell.updateReady": "Update ready",
  "shell.reload": "Reload",
  "shell.offline": "Offline: showing the last saved shell.",
  "shell.swUnavailable": "Service worker unavailable in this context.",
  "shell.settings": "Settings",

  "dockTitle": "Reply to {pane}",
  "nothingWaiting": "Nothing is waiting on this pane.",
  "outcome": "What the pane reports",
  "replies": "Replies",
  "attach": "Attach a file",
  "dockOpen": "Open the reply sheet",
  "dockClose": "Close the reply sheet",

  "explorer.newSpace": "New space",
  "explorer.newTab": "New tab in this space…",
  "explorer.tabIn": "New tab in {space}",
  "explorer.spaceName": "Space name",
  "explorer.spaceStartsShell": "The new space starts with one tab and one shell pane.",
  "explorer.creationStale": "The Herdr space list must be current. If the host changed, reopen this dialog.",

  "install.title": "Install Herdview",
  "install.desc": "Installed, Herdview opens in its own window and keeps the shell for a cold start.",
  "install.button": "Install",
  "install.ios": "On iPhone/iPad: Share ▸ Add to Home Screen, then open it from the home screen.",
  "install.android": "On Android Chrome: menu ▸ Add to Home screen (or Install app).",
  "install.desktop": "In Chrome or Edge: the install button in the address bar, or menu ▸ Install Herdview.",
  "install.done": "Herdview is already installed on this device.",
  "install.unavailable": "This browser cannot offer an install prompt; the steps above still work.",
  "install.shellOff": "The shell worker is not active in this build, so an installed copy has no offline start.",

  /* kit.* — the 12 recipes in src/components/kit/ (blueprint §6, glossary §9.1). */
  "kit.needsYou": "Needs you",
  "kit.running": "Running",
  "kit.idle": "Idle",
  "kit.off": "Offline",
  "kit.pinned": "Pinned",
  "kit.selected": "Selected",
  "kit.composer.writeTo": "Write to {pane}…",
  "kit.composer.send": "Send",
  "kit.composer.sending": "Sending…",
  "kit.decision.open": "Open session",
  "kit.toaster.region": "Notifications",
  "kit.toaster.undo": "Undo",
  "kit.toaster.dismiss": "Dismiss",
  "kit.loading": "Loading",
  "kit.dialog.close": "Close",
} as const;

export type MessageKey = keyof typeof EN;
export type Messages = Record<MessageKey, string>;

const VI: Messages = {
  "app.name": "Herdview",
  "nav.settings": "Cài đặt",
  "settings.title": "Cài đặt",
  "settings.subtitle": "Tùy chọn theo thiết bị, chỉ lưu trong trình duyệt này",
  "settings.open": "Mở cài đặt",
  "settings.close": "Đóng cài đặt",
  "settings.back": "Quay lại",
  "settings.search": "Tìm trong cài đặt",
  "settings.searchHint": "Thử “giao diện”, “phông”, “thiết bị”",
  "settings.noMatch": "Không mục nào khớp “{q}”.",
  "settings.sectionCount": "{n} mục",
  "settings.index": "Tất cả cài đặt",

  "section.appearance": "Giao diện",
  "section.appearance.desc": "Theme, mật độ và cỡ chữ giao diện",
  "section.terminal": "Terminal",
  "section.terminal.desc": "Cỡ chữ và chiều cao dòng của pane",
  "section.alerts": "Cảnh báo",
  "section.alerts.desc": "Cách pane đang chờ thu hút sự chú ý",
  "section.keybar": "Thanh phím",
  "section.keybar.desc": "Hàng phím nhanh phía trên bàn phím",
  "section.machines": "Máy",
  "section.machines.desc": "Các host trình duyệt này đã kết nối",
  "section.devices": "Thiết bị đã ghép",
  "section.devices.desc": "Thông tin thiết bị đã lưu trong trình duyệt này",
  "section.language": "Ngôn ngữ",
  "section.language.desc": "Ngôn ngữ giao diện",
  "section.setup": "Hướng dẫn thiết lập",
  "section.setup.desc": "Kiểm tra từng bước cho lần đầu dùng",
  "section.data": "Dữ liệu",
  "section.data.desc": "Xuất, nhập hoặc đặt lại tùy chọn",
  "section.about": "Giới thiệu",
  "section.about.desc": "Bản dựng, đường dẫn và chẩn đoán",

  "theme.label": "Theme",
  "theme.system": "Theo hệ thống",
  "theme.light": "Sáng",
  "theme.dark": "Tối",
  "theme.hint": "“Theo hệ thống” bám theo thiết lập của hệ điều hành.",
  "density.label": "Mật độ",
  "density.compact": "Gọn",
  "density.cozy": "Thoáng",
  "density.hint": "“Gọn” giảm khoảng đệm ở thanh bên và danh sách.",
  "uiScale.label": "Cỡ giao diện",
  "uiScale.hint": "90% đến 120%. Pane terminal giữ cỡ chữ riêng.",
  "explorerWidth.label": "Độ rộng thanh bên",
  "explorerWidth.hint": "Độ rộng ban đầu; vẫn kéo vạch chia được.",

  "terminal.fontSize": "Cỡ chữ terminal",
  "terminal.lineHeight": "Chiều cao dòng",
  "terminal.hint": "Lát terminal đọc khóa s2.*; trang này chỉ lưu giá trị.",

  "alerts.waiting": "Làm nổi pane đang chờ bạn",
  "alerts.sound": "Phát âm báo ngắn",
  "alerts.hint": "Chỉ là tùy chọn: lát Agents đọc s4.* khi có cảnh báo.",

  "keybar.desc": "Phím được cấu hình ở nơi hiển thị thanh phím.",
  "keybar.open": "Mở Workbench",

  "machines.desc": "Mỗi lần một host. Thêm hoặc đổi host trong hộp thoại kết nối.",
  "machines.open": "Mở kết nối host",
  "machines.status": "Kết nối",
  "machines.online": "Đã nối",
  "machines.offline": "Chưa nối",

  // UX7 views: the Agents list and the Machines table (SDD 2026-12-01 §2.7).
  "agentsTitle": "Pane đang chờ bạn",
  "agents.empty": "Không có pane nào chờ. Agents chỉ liệt kê khi trạng thái của pane nói vậy.",
  "agents.row": "{pane}, {workspace}, {state}",
  "agents.open": "Mở {pane}",
  "agents.loading": "Đang đọc bản ghi cuối…",
  "agents.notCurrent": "Không còn hiện hành",
  "machinesTitle": "Máy",
  "unverified": "Chưa xác minh",
  "machines.col.name": "Tên",
  "machines.col.status": "Trạng thái",
  "machines.col.panes": "Panes",
  "machines.empty": "Chưa máy nào báo về.",
  "machines.checkAgain": "Kiểm tra lại",
  "machines.ok": "Vừa kiểm tra lại.",
  "machines.connecting": "Đang nối…",
  "machines.needsLogin": "Cần đăng nhập",
  "machines.unreachable": "Không tới được",
  "machines.connected": "Đã nối",
  "openWorkbench": "Mở Workbench",

  "devices.empty": "Trình duyệt này chưa lưu thiết bị nào.",
  "devices.gate": "Gate",
  "devices.name": "Thiết bị",
  "devices.id": "Mã",
  "devices.forget": "Quên",
  "devices.forgetConfirm": "Quên “{name}”? Thu hồi trên Gate là bước riêng.",
  "devices.forgotten": "Đã quên.",
  "devices.hint": "Chỉ xóa bí mật cục bộ. Gate vẫn giữ bản ghi của nó cho tới khi bạn thu hồi ở đó.",
  "devices.stranger": "Thiết bị ghép ở nơi khác sẽ hiện ở đây; Gate không gửi sự kiện về nó nên Herdview không thể cảnh báo “It's me / Not me”.",

  "lang.label": "Ngôn ngữ",
  "lang.system": "Theo trình duyệt",
  "lang.hint": "Áp dụng cho Cài đặt và thông báo của vỏ app.",

  "data.export": "Xuất tùy chọn",
  "data.import": "Nhập tùy chọn",
  "data.reset": "Đặt lại tùy chọn S8",
  "data.imported": "Đã nhập {n} tùy chọn.",
  "data.invalid": "Tệp này không phải bản xuất tùy chọn của Herdview.",
  "data.prune": "Chưa có máy chủ đồng bộ: dùng tệp này để mang cài đặt sang thiết bị khác.",
  "data.empty": "Trình duyệt này chưa lưu tùy chọn nào.",
  "data.resetById": "Đặt lại {id}",
  "data.exported": "Đã tạo tệp xuất và tải xuống.",

  "palette.import": "Nhập bảng màu…",
  "palette.title": "Bảng màu",
  "palette.applied": "Đã áp dụng bảng màu “{name}”.",
  "palette.invalid": "Bảng màu bị từ chối: {reason}",
  "palette.reset": "Đặt lại bảng màu",
  "palette.hint": "JSON chỉ chứa token màu --aui-*; không có gì trong đó được thực thi.",

  "setup.title": "Hướng dẫn thiết lập",
  "setup.desc": "Các bước dưới đây đọc phiên đang chạy; không gửi gì lên máy chủ.",
  "setup.step.connect": "Kết nối tới một host",
  "setup.step.scope": "Biết quyền của bạn",
  "setup.step.backend": "Tìm backend",
  "setup.step.pane": "Mở một pane",
  "setup.done": "Xong",
  "setup.pending": "Đang chờ",
  "setup.failed": "Chưa sẵn sàng",
  "setup.skip": "Ẩn hướng dẫn",
  "setup.reopen": "Hiện hướng dẫn",
  "setup.hidden": "Hướng dẫn vẫn ở đây khi cần.",
  "setup.readOnly": "Chỉ đọc: xem được pane nhưng không gõ vào.",
  "setup.act": "Tương tác: được gửi phím cho pane đã xác nhận luồng sống.",
  "setup.noBackend": "Không backend nào trả lời lần đọc inventory.",
  "setup.backendOnline": "{backend} đang online.",
  "setup.noPane": "Chưa mở pane nào.",

  "about.version": "Phiên bản",
  "about.linkPane": "Đường dẫn tới pane hiện tại",
  "about.linkSettings": "Đường dẫn tới trang cài đặt này",
  "about.copy": "Sao chép",
  "about.copied": "Đã sao chép.",
  "about.testError": "Thử trang lỗi",
  "about.testErrorHint": "Ném lỗi trong một component con để chứng minh boundary bắt được.",
  "about.build": "Bản dựng",
  "about.operator": "Bản operator từ xa",
  "about.web": "Bản web cục bộ",

  "error.title": "Đã có lỗi",
  "error.desc": "Herdview gặp lỗi khi hiển thị. Terminal và kết nối host không bị ảnh hưởng.",
  "error.detail": "Chi tiết",
  "error.retry": "Thử lại",
  "error.reload": "Tải lại",
  "error.retryHint": "“Thử lại” hiển thị lại khung nhìn; “Tải lại” lấy bản dựng mới.",

  "shell.updateReady": "Có bản cập nhật",
  "shell.reload": "Tải lại",
  "shell.offline": "Ngoại tuyến: đang dùng vỏ đã lưu.",
  "shell.swUnavailable": "Ngữ cảnh này không dùng được service worker.",
  "shell.settings": "Cài đặt",

  "dockTitle": "Trả lời {pane}",
  "nothingWaiting": "Pane này không chờ gì.",
  "outcome": "Pane báo gì",
  "replies": "Trả lời",
  "attach": "Đính kèm tệp",
  "dockOpen": "Mở bảng trả lời",
  "dockClose": "Đóng bảng trả lời",

  "explorer.newSpace": "Tạo space",
  "explorer.newTab": "Tạo tab trong space này…",
  "explorer.tabIn": "Tạo tab trong {space}",
  "explorer.spaceName": "Tên space",
  "explorer.spaceStartsShell": "Space mới có sẵn một tab và một pane shell.",
  "explorer.creationStale": "Danh sách space của Herdr phải được cập nhật. Nếu đã đổi host, hãy mở lại hộp thoại.",

  "install.title": "Cài Herdview",
  "install.desc": "Khi đã cài, Herdview mở trong cửa sổ riêng và giữ vỏ ứng dụng cho lần mở nguội.",
  "install.button": "Cài đặt",
  "install.ios": "Trên iPhone/iPad: Chia sẻ ▸ Thêm vào Màn hình chính, rồi mở từ màn hình chính.",
  "install.android": "Trên Chrome Android: menu ▸ Thêm vào màn hình chính (hoặc Cài ứng dụng).",
  "install.desktop": "Trên Chrome hoặc Edge: nút cài trên thanh địa chỉ, hoặc menu ▸ Cài Herdview.",
  "install.done": "Herdview đã được cài trên thiết bị này.",
  "install.unavailable": "Trình duyệt này không hiện lời mời cài; các bước ở trên vẫn dùng được.",
  "install.shellOff": "Bản dựng này không bật service worker, nên bản đã cài không có khởi động ngoại tuyến.",

  /* kit.* — 12 recipe trong src/components/kit/ (blueprint §6, thuật ngữ §9.1). */
  "kit.needsYou": "Cần bạn",
  "kit.running": "Đang chạy",
  "kit.idle": "Rảnh",
  "kit.off": "Mất kết nối",
  "kit.pinned": "Đã ghim",
  "kit.selected": "Đã chọn",
  "kit.composer.writeTo": "Soạn cho {pane}…",
  "kit.composer.send": "Gửi",
  "kit.composer.sending": "Đang gửi…",
  "kit.decision.open": "Mở phiên",
  "kit.toaster.region": "Thông báo",
  "kit.toaster.undo": "Hoàn tác",
  "kit.toaster.dismiss": "Đóng",
  "kit.loading": "Đang tải",
  "kit.dialog.close": "Đóng",
};

const DICTS: Record<Lang, Messages> = { en: EN as Messages, vi: VI };

/** The message for `key` in `lang`, falling back to English and then to the key itself. */
export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  const text = DICTS[lang]?.[key] ?? EN[key] ?? key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Every key either language defines, for search and for the parity test. */
export function messageKeys(lang: Lang = "en"): MessageKey[] {
  return Object.keys(DICTS[lang]).sort() as MessageKey[];
}

/** A requested preference and a browser tag ("vi-VN") resolved to a shipped language. */
export function resolveLang(pref: string | null | undefined, tag: string | null | undefined): Lang {
  if (pref === "en" || pref === "vi") return pref;
  const base = (tag ?? "").toLowerCase().split(/[-_]/)[0];
  return base === "vi" ? "vi" : "en";
}

/** The language in effect right now: the pref, else the browser's tag. */
export function currentLang(): Lang {
  const tag = typeof navigator === "undefined" ? "en" : navigator.language;
  return resolveLang(getPref<string>(LANG_KEY, "system"), tag);
}

function subscribe(listener: () => void): () => void {
  return subscribePrefs(listener);
}

/** The language, re-rendering when the pref changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, currentLang, currentLang);
}

export function setLang(pref: LangPref): void {
  setPref(LANG_KEY, pref);
  applyLang();
}

/** Keep `<html lang>` honest for screen readers and hyphenation. */
export function applyLang(lang: Lang = currentLang()): Lang {
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  return lang;
}

export interface Translator {
  lang: Lang;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

export function useT(): Translator {
  const lang = useLang();
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  return { lang, t };
}
