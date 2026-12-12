/* eslint-disable @typescript-eslint/ban-ts-comment, react-hooks/exhaustive-deps, react-hooks/set-state-in-effect, react-hooks/refs, react-hooks/purity, @next/next/no-img-element --
   kept exactly as upstream wrote it so the shell behaves the same; measured against the upstream site (see the port notes). */
// @ts-nocheck -- faithful port of upstream's minified app-shell chunk; the typed public API is in ./index.tsx.
/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { EmptyState as BaseEmptyState } from "@tavrix/components/empty-state";
import { Skeleton as BaseSkeleton } from "@tavrix/components/skeleton";
import { t as CommandMenu } from "@tavrix/components/command-menu";
import { DropdownMenu } from "@tavrix/components/dropdown-menu";
import { HugeiconsIcon } from "./hugeicons";
import {
  ArrowDown01Icon,
  File02Icon,
  Folder01Icon,
  Search01Icon,
  SidebarLeftIcon,
} from "./icons";
/* Trimmed 55 unused upstream demo icons (doc/sheet/folder/rail editors). */
const ArrowLeft01Icon = [
  [
    "path",
    {
      d: "M15 6C15 6 9.00001 10.4189 9 12C8.99999 13.5812 15 18 15 18",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
];
const ChatsIcon = [
  [
    "path",
    {
      d: "M21.5 12C21.5 17.2467 17.2467 21.5 12 21.5C10.3719 21.5 8.8394 21.0904 7.5 20.3687C5.63177 19.362 4.37462 20.2979 3.26592 20.4658C3.09774 20.4913 2.93024 20.4302 2.80997 20.31C2.62741 20.1274 2.59266 19.8451 2.6935 19.6074C3.12865 18.5818 3.5282 16.6382 2.98341 15C2.6698 14.057 2.5 13.0483 2.5 12C2.5 6.75329 6.75329 2.5 12 2.5C17.2467 2.5 21.5 6.75329 21.5 12Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M12.1257 12H12.0007M8.125 12H8M16.125 12H16M12.2507 12C12.2507 12.1381 12.1388 12.25 12.0007 12.25C11.8627 12.25 11.7507 12.1381 11.7507 12C11.7507 11.8619 11.8627 11.75 12.0007 11.75C12.1388 11.75 12.2507 11.8619 12.2507 12ZM8.25 12C8.25 12.1381 8.13807 12.25 8 12.25C7.86193 12.25 7.75 12.1381 7.75 12C7.75 11.8619 7.86193 11.75 8 11.75C8.13807 11.75 8.25 11.8619 8.25 12ZM16.25 12C16.25 12.1381 16.1381 12.25 16 12.25C15.8619 12.25 15.75 12.1381 15.75 12C15.75 11.8619 15.8619 11.75 16 11.75C16.1381 11.75 16.25 11.8619 16.25 12Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const CommandLineIcon = [
  [
    "path",
    {
      d: "M14 4H10C6.22876 4 4.34315 4 3.17157 5.17157C2 6.34315 2 8.22876 2 12C2 15.7712 2 17.6569 3.17157 18.8284C4.34315 20 6.22876 20 10 20H14C17.7712 20 19.6569 20 20.8284 18.8284C22 17.6569 22 15.7712 22 12C22 8.22876 22 6.34315 20.8284 5.17157C19.6569 4 17.7712 4 14 4Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M7 9L8.83981 10.5858C9.61327 11.2525 10 11.5858 10 12C10 12.4142 9.61327 12.7475 8.83981 13.4142L7 15",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M13 16H17",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const ComputerIcon = [
  [
    "path",
    {
      d: "M14 21H16M14 21C13.1716 21 12.5 20.3284 12.5 19.5V17L12 17M14 21H10M10 21H8M10 21C10.8284 21 11.5 20.3284 11.5 19.5V17L12 17M12 17V21",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M16 3H8C5.17157 3 3.75736 3 2.87868 3.87868C2 4.75736 2 6.17157 2 9V11C2 13.8284 2 15.2426 2.87868 16.1213C3.75736 17 5.17157 17 8 17H16C18.8284 17 20.2426 17 21.1213 16.1213C22 15.2426 22 13.8284 22 11V9C22 6.17157 22 4.75736 21.1213 3.87868C20.2426 3 18.8284 3 16 3Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const Moon02Icon = [
  [
    "path",
    {
      d: "M21.5 14.0784C20.3003 14.7189 18.9301 15.0821 17.4751 15.0821C12.7491 15.0821 8.91792 11.2509 8.91792 6.52485C8.91792 5.06986 9.28105 3.69968 9.92163 2.5C5.66765 3.49698 2.5 7.31513 2.5 11.8731C2.5 17.1899 6.8101 21.5 12.1269 21.5C16.6849 21.5 20.503 18.3324 21.5 14.0784Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
];
const PaintBoardIcon = [
  [
    "path",
    {
      d: "M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C12.8417 22 14 22.1163 14 21C14 20.391 13.6832 19.9212 13.3686 19.4544C12.9082 18.7715 12.4523 18.0953 13 17C13.6667 15.6667 14.7778 15.6667 16.4815 15.6667C17.3334 15.6667 18.3334 15.6667 19.5 15.5C21.601 15.1999 22 13.9084 22 12Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "circle",
    {
      cx: "9.5",
      cy: "8.5",
      r: "1.5",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "circle",
    {
      cx: "16.5",
      cy: "9.5",
      r: "1.5",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M7.125 15H7M7.25 15C7.25 15.1381 7.13807 15.25 7 15.25C6.86193 15.25 6.75 15.1381 6.75 15C6.75 14.8619 6.86193 14.75 7 14.75C7.13807 14.75 7.25 14.8619 7.25 15Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const SettingsIcon = [
  [
    "path",
    {
      d: "M21.3175 7.14139L20.8239 6.28479C20.4506 5.63696 20.264 5.31305 19.9464 5.18388C19.6288 5.05472 19.2696 5.15664 18.5513 5.36048L17.3311 5.70418C16.8725 5.80994 16.3913 5.74994 15.9726 5.53479L15.6357 5.34042C15.2766 5.11043 15.0004 4.77133 14.8475 4.37274L14.5136 3.37536C14.294 2.71534 14.1842 2.38533 13.9228 2.19657C13.6615 2.00781 13.3143 2.00781 12.6199 2.00781H11.5051C10.8108 2.00781 10.4636 2.00781 10.2022 2.19657C9.94085 2.38533 9.83106 2.71534 9.61149 3.37536L9.27753 4.37274C9.12465 4.77133 8.84845 5.11043 8.48937 5.34042L8.15249 5.53479C7.73374 5.74994 7.25259 5.80994 6.79398 5.70418L5.57375 5.36048C4.85541 5.15664 4.49625 5.05472 4.17867 5.18388C3.86109 5.31305 3.67445 5.63696 3.30115 6.28479L2.80757 7.14139C2.45766 7.74864 2.2827 8.05227 2.31666 8.37549C2.35061 8.69871 2.58483 8.95918 3.05326 9.48012L4.0843 10.6328C4.3363 10.9518 4.51521 11.5078 4.51521 12.0077C4.51521 12.5078 4.33636 13.0636 4.08433 13.3827L3.05326 14.5354C2.58483 15.0564 2.35062 15.3168 2.31666 15.6401C2.2827 15.9633 2.45766 16.2669 2.80757 16.8741L3.30114 17.7307C3.67443 18.3785 3.86109 18.7025 4.17867 18.8316C4.49625 18.9608 4.85542 18.8589 5.57377 18.655L6.79394 18.3113C7.25263 18.2055 7.73387 18.2656 8.15267 18.4808L8.4895 18.6752C8.84851 18.9052 9.12464 19.2442 9.2775 19.6428L9.61149 20.6403C9.83106 21.3003 9.94085 21.6303 10.2022 21.8191C10.4636 22.0078 10.8108 22.0078 11.5051 22.0078H12.6199C13.3143 22.0078 13.6615 22.0078 13.9228 21.8191C14.1842 21.6303 14.294 21.3003 14.5136 20.6403L14.8476 19.6428C15.0004 19.2442 15.2765 18.9052 15.6356 18.6752L15.9724 18.4808C16.3912 18.2656 16.8724 18.2055 17.3311 18.3113L18.5513 18.655C19.2696 18.8589 19.6288 18.9608 19.9464 18.8316C20.264 18.7025 20.4506 18.3785 20.8239 17.7307L21.3175 16.8741C21.6674 16.2669 21.8423 15.9633 21.8084 15.6401C21.7744 15.3168 21.5402 15.0564 21.0718 14.5354L20.0407 13.3827C19.7887 13.0636 19.6098 12.5078 19.6098 12.0077C19.6098 11.5078 19.7888 10.9518 20.0407 10.6328L21.0718 9.48012C21.5402 8.95918 21.7744 8.69871 21.8084 8.37549C21.8423 8.05227 21.6674 7.74864 21.3175 7.14139Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M15.5195 12C15.5195 13.933 13.9525 15.5 12.0195 15.5C10.0865 15.5 8.51953 13.933 8.51953 12C8.51953 10.067 10.0865 8.5 12.0195 8.5C13.9525 8.5 15.5195 10.067 15.5195 12Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const SidebarRightIcon = [
  [
    "path",
    {
      d: "M2 12C2 8.3109 2 6.46633 2.81382 5.1588C3.1149 4.67505 3.48891 4.2543 3.91891 3.91557C5.08116 3.00003 6.72077 3.00003 10 3.00003H14C17.2792 3.00003 18.9188 3.00003 20.0811 3.91557C20.5111 4.2543 20.8851 4.67505 21.1862 5.1588C22 6.46633 22 8.3109 22 12C22 15.6892 22 17.5337 21.1862 18.8413C20.8851 19.325 20.5111 19.7458 20.0811 20.0845C18.9188 21 17.2792 21 14 21H10C6.72077 21 5.08116 21 3.91891 20.0845C3.48891 19.7458 3.1149 19.325 2.81382 18.8413C2 17.5337 2 15.6892 2 12Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M14.5 3.00003L14.5 21",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M18 7.00006H19M18 10.0001H19",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const Sun03Icon = [
  [
    "path",
    {
      d: "M17 12C17 14.7614 14.7614 17 12 17C9.23858 17 7 14.7614 7 12C7 9.23858 9.23858 7 12 7C14.7614 7 17 9.23858 17 12Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M12 2V3.5M12 20.5V22M19.0708 19.0713L18.0101 18.0106M5.98926 5.98926L4.9286 4.9286M22 12H20.5M3.5 12H2M19.0713 4.92871L18.0106 5.98937M5.98975 18.0107L4.92909 19.0714",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const TranslateIcon = [
  [
    "path",
    {
      d: "M5 5.82759H7.7M11 5.82759H9.5M7.7 5.82759H9.5M7.7 5.82759V5M9.5 5.82759C9.18351 6.95937 8.52075 8.02923 7.76429 8.96946M5.83571 11C6.44723 10.4377 7.13788 9.74802 7.76429 8.96946M7.76429 8.96946C7.37857 8.51724 6.83857 7.78558 6.68429 7.45455M7.76429 8.96946L8.92143 10.1724",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M13.5 19L14.3333 17M18.5 19L17.6667 17M14.3333 17L16 13L17.6667 17M14.3333 17H17.6667",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M14 10V8C14 5.17157 14 3.75736 13.1213 2.87868C12.2426 2 10.8284 2 8 2C5.17157 2 3.75736 2 2.87868 2.87868C2 3.75736 2 5.17157 2 8C2 10.8284 2 12.2426 2.87868 13.1213C3.75736 14 5.17157 14 8 14H10",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M10 16C10 13.1716 10 11.7574 10.8787 10.8787C11.7574 10 13.1716 10 16 10C18.8284 10 20.2426 10 21.1213 10.8787C22 11.7574 22 13.1716 22 16C22 18.8284 22 20.2426 21.1213 21.1213C20.2426 22 18.8284 22 16 22C13.1716 22 11.7574 22 10.8787 21.1213C10 20.2426 10 18.8284 10 16Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
  [
    "path",
    {
      d: "M4 16.5C4 17.9045 4 18.6067 4.33706 19.1111C4.48298 19.3295 4.67048 19.517 4.88886 19.6629C5.39331 20 6.09554 20 7.5 20",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "4",
    },
  ],
  [
    "path",
    {
      d: "M20 7.5C20 6.09554 20 5.39331 19.6629 4.88886C19.517 4.67048 19.3295 4.48298 19.1111 4.33706C18.6067 4 17.9045 4 16.5 4",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "5",
    },
  ],
];
const UserIcon = [
  [
    "path",
    {
      d: "M20 21.0001C19.713 17.269 16.7289 14.3151 12.995 14.0662L12 13.9999C11.6446 14.0096 11.3134 14.0225 11.0008 14.0378C7.3 14.2192 4.28417 17.3057 4 21.0001",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "circle",
    {
      cx: "12",
      cy: "6.99988",
      r: "4",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const Icon = ({ icon, size = 16, stroke = 1.9, color = "currentColor" }) => (
  <HugeiconsIcon icon={icon} size={size} strokeWidth={stroke} color={color} aria-hidden={true} />
);
const yt = 900;
const bt = 1440;
const Z = (e, t, n) => Math.min(n, Math.max(t, e));
const xt = (e) => {
  const t = e.trim();
  if (!t) return "";
  const n = Intl.Segmenter;
  if (n) for (const e of new n().segment(t)) return e.segment;
  return Array.from(t)[0];
};
const St = (e) => (Number.isFinite(e) ? (e > 999 ? "999+" : String(Math.max(0, Math.round(e)))) : "");
function AppShell({
  children,
  active,
  onNavigate,
  workspace = "herdgate",
  workspaceMeta = "",
  user = {
    name: "",
  },
  nav: s = [],
  projects = [],
  groups,
  sidebarWidth,
  panel,
  panelTitle = "Workspace",
  panelHeader,
  panelOpen: controlledPanelOpen,
  onPanelOpenChange,
  back,
  defaultPanelOpen = true,
  defaultCollapsed = false,
  collapsed: controlledCollapsed,
  onCollapsedChange,
  drawerOpen: controlledDrawerOpen,
  onDrawerOpenChange,
  panelWidth,
  header: k,
  className,
  layout,
  commands: customCommands,
  onRunCommand,
  commandPlaceholder,
  commandOpen: controlledCmdOpen,
  onCommandOpenChange,
  commandTestId,
  searchPlaceholder = "Search…",
  searchTestId,
  workspaceMenu,
  workspaceAction,
  userMenu,
  language = "en",
  onLanguageChange,
  theme = "dark",
  onThemeChange,
  onSettings,
  sidebarContent,
  sidebarFooter,
  hideFloatingButtons = false,
  error: shellError = null,
}) {
  const [P, F] = useControllable(controlledCollapsed, defaultCollapsed, onCollapsedChange);
  const I = {
    default: 272,
    min: 220,
    max: 380,
    ...sidebarWidth,
  };
  const ue = {
    default: 360,
    min: 280,
    max: 560,
    ...panelWidth,
  };
  const [de, pe] = useState(I.default);
  const [me, ge] = useState(0);
  const _e = Math.max(1, me / bt);
  const ve = {
    min: ue.min,
    default: Math.round(ue.default * _e),
    max: Math.round(ue.max * _e),
  };
  const [ye, be] = useState(null);
  const Se = Math.min(ve.max, Math.max(ve.min, ye ?? ve.default));
  const we = (e) => be(e);
  const [z, B] = useControllable(controlledPanelOpen, defaultPanelOpen, onPanelOpenChange);
  const V = Boolean(panel);
  const [Ae, je] = useState(false);
  const Me = useRef(null);
  const Ne = useRef(null);
  const Pe = useRef(null);
  const [U, Fe] = useState(false);
  const Ie = useRef(false);
  const [W, Be] = useControllable(controlledDrawerOpen, false, onDrawerOpenChange);
  useLayoutEffect(() => {
    const e = Me.current;
    if (!e) return;
    const t = () => {
      ge(e.offsetWidth);
      const t = e.offsetWidth <= yt;
      if (t !== Ie.current) {
        Ie.current = t;
        Fe(t);
        if (!t) {
          Be(false);
        }
        B(!t && defaultPanelOpen);
      }
    };
    t();
    const n = new ResizeObserver(t);
    n.observe(e);
    return () => n.disconnect();
  }, []);
  const G = P && !U;
  const Ve = U ? !W : false;
  const Ge = U ? (W ? "side" : V && z ? "panel" : null) : null;
  const Ke = useRef(null);
  useEffect(() => {
    const e = Me.current;
    const t = Ke.current;
    if (((Ke.current = Ge), e && t !== Ge)) {
      if (Ge) {
        const t = e.querySelector(Ge === "side" ? ":scope > .ui-as-side" : ":scope > .ui-as-panel");
        if (t) {
          Rt(t)?.focus({
            preventScroll: true,
          });
        }
      } else if (t) {
        const n = e.querySelector(t === "side" ? ":scope > .ui-as-side" : ":scope > .ui-as-panel");
        const r = document.activeElement;
        if (!r || r === document.body || n?.contains(r)) {
          e.querySelector(t === "side" ? ":scope > .ui-as-side-open" : ":scope > .ui-as-panel-open")?.focus({
            preventScroll: true,
          });
        }
      }
    }
  }, [Ge]);
  const Ze = () => B(true);
  const K = (e) => {
    Be(false);
    onNavigate?.(e);
  };
  const [Qe, $e] = useControllable(controlledCmdOpen, false, onCommandOpenChange);
  const et = useRef(null);
  const cmdOpenerRef = useRef(null);
  const openCmd = () => {
    cmdOpenerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : et.current;
    $e(true);
  };
  const nt = () => {
    $e(false);
    (cmdOpenerRef.current ?? et.current)?.focus({
      preventScroll: true,
    });
  };
  const rt = {
    id: "go",
    label: "Go to",
    commands: [
      ...(groups ? groups.flatMap((e) => e.items) : s),
      ...(groups
        ? []
        : projects.map((e) => ({
            label: e,
            icon: Folder01Icon,
          }))),
    ].map((e, t) => ({
      id: `go:${t}:${e.label}`,
      label: e.label,
      icon: <Icon icon={e.icon} size={16} />,
    })),
  };
  // Fork O2: when `commands` is passed, never leak upstream demo `commandGroups`.
  const it = customCommands !== undefined ? customCommands : [rt];
  useEffect(() => {
    if (!W) return;
    const e = (e) => e.key === "Escape" && Be(false);
    document.addEventListener("keydown", e);
    return () => document.removeEventListener("keydown", e);
  }, [W]);
  useEffect(() => {
    if (!U || !z) return;
    const e = (e) => e.key === "Escape" && B(false);
    document.addEventListener("keydown", e);
    return () => document.removeEventListener("keydown", e);
  }, [U, z]);
  const Mt = workspace.trim() || "Workspace";
  const Nt = user.name.trim();
  const Pt = Nt.split(/\s+/).filter(
    (e, t, n) => e && !(t > 0 && t === n.length - 1 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(e)),
  );
  const Ft = Pt.length ? (xt(Pt[0]) + (Pt.length > 1 ? xt(Pt[Pt.length - 1]) : "")).toUpperCase() : "";
  const [It, Lt] = useState(null);
  const Vt = user.avatar && It !== user.avatar;
  const Ht = user.email ?? "";
  const qt = back && (
    <button
      className="ui-as-side__back"
      type="button"
      aria-label={back.label ?? "Back to app"}
      onClick={() => K(back.label ?? "Back to app")}
    >
      <Icon icon={ArrowLeft01Icon} size={15} />
      <span>{back.title}</span>
    </button>
  );
  const Jt =
    workspaceMenu !== undefined
      ? workspaceMenu
      : [
          {
            label: "Settings",
            icon: SettingsIcon,
            onSelect: () => (onSettings ? onSettings() : K("Settings")),
          },
        ];
  const Zt =
    qt ||
    (Jt === false ? (
      <div className="ui-as-side__workspace" data-static="">
        <span className="ui-as-side__logo">{xt(Mt).toLowerCase()}</span>
        <span className="ui-as-side__name" title={Mt}>
          {Mt}
        </span>
      </div>
    ) : (
      <ShellMenu
        className="ui-as-ws-menu"
        items={Jt}
        trigger={({ open, toggle }) => (
          <button
            className="ui-as-side__workspace"
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={toggle}
          >
            <span className="ui-as-side__logo">{xt(Mt).toLowerCase()}</span>
            <span className="ui-as-side__name" title={Mt}>
              {Mt}
            </span>
            <Icon icon={ArrowDown01Icon} size={13} />
          </button>
        )}
      />
    ));
  const defaultUserItems = [
    {
      label: "Language",
      icon: TranslateIcon,
      submenu: [
        {
          label: "English",
          checked: language === "en",
          onSelect: () => onLanguageChange?.("en"),
        },
        {
          label: "Tiếng Việt",
          checked: language === "vi",
          onSelect: () => onLanguageChange?.("vi"),
        },
      ],
    },
    {
      label: "Appearance",
      icon: PaintBoardIcon,
      submenu: [
        ["System", "system", ComputerIcon],
        ["Light", "light", Sun03Icon],
        ["Dark", "dark", Moon02Icon],
      ].map(([label, val, icon]) => ({
        label,
        icon,
        checked: theme === val,
        onSelect: () => onThemeChange?.(val),
      })),
    },
    {
      label: "Settings",
      icon: SettingsIcon,
      divider: true,
      onSelect: () => (onSettings ? onSettings() : K("Settings")),
    },
  ];
  const Qt =
    userMenu === false ? null : (
      <ShellMenu
        side="top"
        className="ui-as-user-menu"
        header={
          <span className="ui-as-account">
            {Vt ? (
              <img src={user.avatar} alt="" width={30} height={30} />
            ) : (
              <span className="ui-as-user__initials">{Ft || <Icon icon={UserIcon} size={14} />}</span>
            )}
            <span className="ui-as-account__text">
              <b>{Nt || "Account"}</b>
              {Ht && <small>{Ht}</small>}
            </span>
          </span>
        }
        items={userMenu ?? defaultUserItems}
        trigger={({ open, toggle }) => (
          <button
            type="button"
            className="ui-as-user"
            data-testid="shell-user-menu"
            aria-haspopup="menu"
            aria-expanded={open}
            title={G ? Nt || "Account" : undefined}
            onClick={toggle}
          >
            {Vt ? (
              <img src={user.avatar} alt="" width={21} height={21} onError={() => Lt(user.avatar ?? null)} />
            ) : (
              <span className="ui-as-user__initials">{Ft || <Icon icon={UserIcon} size={12} />}</span>
            )}
            <span className="ui-as-user__name" title={Nt || undefined}>
              {Nt || "Account"}
            </span>
            <Icon icon={ArrowDown01Icon} size={13} />
          </button>
        )}
      />
    );
  /* Trimmed unused upstream rail, chats list, and sideCards (news / setup-guide) demo sections. */
  const sn = (
    <>
      <header className="ui-as-side__head">
        {Zt}
        <span className="ui-as-side__tools">
          {workspaceAction}
          {U && (
            <button
              className="ui-as-icon-btn"
              type="button"
              aria-label="Close sidebar"
              onClick={() => Be(false)}
            >
              <Icon icon={SidebarLeftIcon} size={16} />
            </button>
          )}
          {!U && !workspaceAction && (
            <button
              className="ui-as-icon-btn"
              type="button"
              aria-label={G ? "Expand sidebar" : "Collapse sidebar"}
              title={G ? "Expand sidebar" : undefined}
              onClick={() => F(!P)}
            >
              <Icon icon={SidebarLeftIcon} size={16} />
            </button>
          )}
        </span>
      </header>
      <button
        ref={et}
        className="ui-as-side__search"
        type="button"
        data-testid={searchTestId}
        title={G ? `${searchPlaceholder} ⌘K` : undefined}
        aria-keyshortcuts="Meta+K"
        aria-haspopup="dialog"
        aria-expanded={Qe}
        onClick={openCmd}
      >
        <Icon icon={Search01Icon} size={15} />
        <span>{searchPlaceholder}</span>
        <kbd>⌘K</kbd>
      </button>
      <nav className="ui-as-side__nav" aria-label="Main menu">
        {sidebarContent ?? (
          <>
            <div className="ui-as-side__group">
              {s.map((e, n) => (
                <button
                  key={`${n}-${e.label}`}
                  type="button"
                  className="ui-as-side__item"
                  aria-current={active === e.label ? "page" : undefined}
                  title={G ? e.label : undefined}
                  onClick={() => K(e.label)}
                >
                  <Icon icon={e.icon} size={16} />
                  <span className="ui-as-side__text" title={e.label}>
                    {e.label}
                  </span>
                  {!!e.count && e.count > 0 && (
                    <span className="ui-as-side__count" title={e.count.toLocaleString()}>
                      {St(e.count)}
                    </span>
                  )}
                </button>
              ))}
            </div>
            {groups ? (
              groups.map((e, n) => (
                <div key={`${n}-${e.label}`} className="ui-as-side__group">
                  <span className="ui-as-side__label">{e.label}</span>
                  {e.items.length === 0 && e.empty && <span className="ui-as-side__empty">{e.empty}</span>}
                  {e.items.map((e, n) => (
                    <button
                      key={`${n}-${e.label}`}
                      type="button"
                      className="ui-as-side__item"
                      aria-current={active === e.label ? "page" : undefined}
                      title={G ? e.label : undefined}
                      onClick={() => K(e.label)}
                    >
                      <Icon icon={e.icon} size={16} />
                      <span className="ui-as-side__text" title={e.label}>
                        {e.label}
                      </span>
                      {!!e.count && e.count > 0 && (
                        <span className="ui-as-side__count" title={e.count.toLocaleString()}>
                          {St(e.count)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              ))
            ) : (
              <>
                <span className="ui-as-side__label">Projects</span>
                {projects.length === 0 && <span className="ui-as-side__empty">No projects yet</span>}
                {projects.map((e, n) => (
                  <button
                    key={`${n}-${e}`}
                    type="button"
                    className="ui-as-side__item"
                    aria-current={active === e ? "page" : undefined}
                    title={G ? e : undefined}
                    onClick={() => K(e)}
                  >
                    <Icon icon={Folder01Icon} size={16} />
                    <span className="ui-as-side__text" title={e}>
                      {e}
                    </span>
                  </button>
                ))}
              </>
            )}
          </>
        )}
      </nav>
      <div className="ui-as-side__foot">
        {sidebarFooter}
        {Qt}
      </div>
    </>
  );
  return (
      <div
        ref={Me}
        className={["ui-as", "ui-as-app", className].filter(Boolean).join(" ")}
        style={{
          "--side-w": `${de}px`,
          "--panel-w": `${Se}px`,
        }}
        data-collapsed={G || undefined}
        data-drawer={(U && W) || undefined}
        data-panel={V ? (z ? "open" : "closed") : undefined}
        data-resizing={Ae || undefined}
        data-header={k ? "" : undefined}
        data-layout={layout}
        data-hide-floating={hideFloatingButtons ? "" : undefined}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k" && !Qe) {
            if (e.target instanceof Element && e.target.closest('.xterm, [data-testid="workbench-pane-terminal"]')) return;
            e.preventDefault();
            e.stopPropagation();
            openCmd();
          }
        }}
      >
        {Qe && (
          <div
            className="ui-as-cmd"
            data-testid={commandTestId}
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            onPointerDown={(e) => e.target === e.currentTarget && nt()}
          >
            <CommandMenu
              groups={it}
              placeholder={commandPlaceholder}
              autoFocus={true}
              onClose={nt}
              onRun={(e) => {
                nt();
                if (onRunCommand) {
                  onRunCommand(e);
                } else if (e.startsWith("go:")) {
                  K(e.split(":").slice(2).join(":"));
                }
              }}
            />
          </div>
        )}
        <button
          className="ui-as-icon-btn ui-as-side-open"
          type="button"
          aria-label="Open sidebar"
          tabIndex={Ve ? 0 : -1}
          inert={!!Ge}
          onClick={() => (U ? Be(true) : F(false))}
        >
          <Icon icon={SidebarLeftIcon} size={16} />
        </button>
        {V && (
          <button
            className="ui-as-icon-btn ui-as-panel-open"
            type="button"
            aria-label={`Open ${panelTitle.toLowerCase()}`}
            tabIndex={z ? -1 : 0}
            inert={!!Ge}
            onClick={Ze}
          >
            <Icon icon={SidebarRightIcon} size={16} />
          </button>
        )}
        <div
          className="ui-as-scrim"
          aria-hidden="true"
          onClick={() => {
            Be(false);
            if (U) {
              B(false);
            }
          }}
        />
        {k && (
          <>
            <div ref={Pe} className="ui-as-bar ui-as-bar--side" inert={Ve}>
              {Zt}
              <button
                className="ui-as-icon-btn"
                type="button"
                aria-label={G ? "Expand sidebar" : "Collapse sidebar"}
                title={G ? "Expand sidebar" : undefined}
                onClick={() => F(!P)}
              >
                <Icon icon={SidebarLeftIcon} size={16} />
              </button>
            </div>
            <div className="ui-as-bar ui-as-bar--main" inert={!!Ge}>
              <div className="ui-as-bar__title">{k.title}</div>
              {k.actions && <div className="ui-as-bar__actions">{k.actions}</div>}
            </div>
          </>
        )}
        <aside
          ref={Ne}
          className="ui-as-side"
          inert={Ve || Ge === "panel"}
          onPointerEnter={() => Pe.current?.setAttribute("data-hot", "")}
          onPointerLeave={() => Pe.current?.removeAttribute("data-hot")}
        >
          {sn}
        </aside>
        {!Ve && !U && !G && (
          <Resizer edge="left" label="Resize sidebar" value={de} {...I} onChange={pe} onDrag={je} root={Me} />
        )}
        <main className="ui-as-main" inert={!!Ge}>
          {shellError ? (
            <div className="ui-as-error" data-testid="shell-error" role="alert">
              <EmptyState
                title={shellError.title}
                text={shellError.text}
                action={
                  <div className="ui-as-error__actions">
                    {shellError.onRetry && (
                      <button type="button" className="ui-as-error__btn ui-as-error__btn--pri" data-testid="shell-error-retry" onClick={shellError.onRetry}>
                        {shellError.retryLabel ?? "Retry"}
                      </button>
                    )}
                    {shellError.onCopyReport && (
                      <button type="button" className="ui-as-error__btn" data-testid="shell-error-report" onClick={shellError.onCopyReport}>
                        {shellError.reportLabel ?? "Copy report"}
                      </button>
                    )}
                  </div>
                }
              />
              {shellError.detail && (
                <details className="ui-as-error__detail">
                  <summary>{shellError.detailLabel ?? "Details"}</summary>
                  <pre>{shellError.detail}</pre>
                </details>
              )}
            </div>
          ) : (
            children
          )}
        </main>
        {V && z && !U && (
          <Resizer
            edge="right"
            label={`Resize ${panelTitle.toLowerCase()}`}
            value={Se}
            {...ve}
            onChange={we}
            onDrag={je}
            root={Me}
          />
        )}
        {V && (
          <aside className="ui-as-panel" aria-label={panelTitle} data-ws={panelHeader === false ? undefined : ""} inert={!z || Ge === "side"}>
            {panelHeader === false ? (
              <div className="ui-as-panel__plain">{panel}</div>
            ) : (
              <>
                <header className="ui-as-panel__head">
                  {panelHeader ?? <span>{panelTitle}</span>}
                  <button
                    className="ui-as-icon-btn"
                    type="button"
                    aria-label={`Close ${panelTitle.toLowerCase()}`}
                    onClick={() => B(false)}
                  >
                    <Icon icon={SidebarRightIcon} size={16} />
                  </button>
                </header>
                <div className="ui-as-panel__body">
                  {panel}
                </div>
              </>
            )}
          </aside>
        )}
      </div>
  );
}
function Resizer({ edge, label, value, default: r, min, max, onChange, onDrag, root }) {
  const l = useRef(null);
  const [u, d] = useState(false);
  const f = edge === "left" ? 1 : -1;
  const p = (e) => {
    if (e.button !== 0) return;
    const t = root.current;
    const r = t && t.offsetWidth ? t.getBoundingClientRect().width / t.offsetWidth : 1;
    l.current = {
      x: e.clientX,
      width: value,
      scale: r || 1,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
    d(true);
    onDrag(true);
  };
  const m = (e) => {
    const t = l.current;
    if (t) {
      onChange(Z(Math.round(t.width + ((e.clientX - t.x) / t.scale) * f), min, max));
    }
  };
  const h = () => {
    if (l.current) {
      l.current = null;
      d(false);
      onDrag(false);
    }
  };
  return (
    <div
      className="ui-as-resizer"
      data-edge={edge}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      data-dragging={u || undefined}
      onPointerDown={p}
      onPointerMove={m}
      onPointerUp={h}
      onPointerCancel={h}
      onLostPointerCapture={h}
      onDoubleClick={() => onChange(r)}
      onKeyDown={(e) => {
        const t = e.shiftKey ? 48 : 16;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          onChange(Z(value + (e.key === "ArrowRight" ? t : -t) * f, min, max));
        }
        if (e.key === "Home") {
          onChange(min);
        }
        if (e.key === "End") {
          onChange(max);
        }
      }}
    />
  );
}
function useControllable(e, t, n) {
  const [r, i] = useState(t);
  return [
    e ?? r,
    (e) => {
      i(e);
      return n?.(e);
    },
  ];
}
/* Trimmed unused upstream demo views: Tabs/Filter/Chats/WorkArea/Doc/Sheet/Folder/WorkspacePanel. */
const Rt = (e) =>
  [...e.querySelectorAll("button, [href], input, select, textarea, [tabindex]")].find(
    (e) =>
      e.tabIndex >= 0 && !e.disabled && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden",
  );
function ShellMenu({ trigger, items, align = "start", side = "bottom", title, header, className }) {
  return (
    <DropdownMenu
      trigger={({ open, toggle }) =>
        trigger({
          open,
          toggle: () => toggle(),
        })
      }
      items={items}
      align={align}
      side={side}
      title={title}
      header={header}
      className={["ui-as-anchor", className].filter(Boolean).join(" ")}
      menuClassName="ui-as-popover ui-as-menu"
    />
  );
}
function EmptyState({ title, text, action, icon = File02Icon, bare }) {
  return <BaseEmptyState className="ui-as-empty" title={title} text={text} action={action} icon={icon} bare={bare} />;
}
function Skeleton({ width = "100%", height = 12, radius, className }) {
  return (
    <BaseSkeleton
      width={width}
      height={height}
      radius={radius}
      className={["ui-as-skel", className].filter(Boolean).join(" ")}
    />
  );
}
export {
  AppShell,
  ArrowLeft01Icon,
  ChatsIcon,
  CommandLineIcon,
  ComputerIcon,
  EmptyState,
  Icon,
  Moon02Icon,
  PaintBoardIcon,
  SettingsIcon,
  ShellMenu,
  SidebarRightIcon,
  Skeleton,
  Sun03Icon,
  TranslateIcon,
  UserIcon,
};
export {
  Activity01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Copy01Icon,
  File01Icon,
  FileCodeIcon,
  Folder01Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  PlusSignIcon,
  Search01Icon,
  SidebarLeftIcon,
  Tick02Icon,
} from "./icons";
