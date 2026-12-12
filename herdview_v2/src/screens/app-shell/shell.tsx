/* eslint-disable @typescript-eslint/ban-ts-comment, react-hooks/exhaustive-deps, react-hooks/set-state-in-effect, react-hooks/refs, react-hooks/purity, @next/next/no-img-element --
   kept exactly as upstream wrote it so the shell behaves the same; measured against the upstream site (see the port notes). */
// @ts-nocheck -- faithful port of upstream's minified app-shell chunk; the typed public API is in ./index.tsx.
/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import {
  Fragment,
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { EmptyState as BaseEmptyState } from "@tavrix/components/empty-state";
import { Skeleton as BaseSkeleton, Loading as BaseLoading } from "@tavrix/components/skeleton";
import { n as commandGroups, t as CommandMenu } from "@tavrix/components/command-menu";
import { DropdownMenu } from "@tavrix/components/dropdown-menu";
import { FilterMenu } from "@tavrix/components/filter-menu";
import "@tavrix/components/icon-button";
import { Popover } from "@tavrix/components/popover";
import { SetupGuide } from "@tavrix/components/setup-guide";
import { Spinner as BaseSpinner } from "@tavrix/components/spinner";
import { TextField } from "@tavrix/components/text-field";
import { HugeiconsIcon } from "./hugeicons";
import {
  Activity01Icon,
  Link01Icon,
  SortingAZ01Icon_r,
  SortingAZ01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  Calendar03Icon,
  HelpCircleIcon,
  SidebarLeftIcon_r,
  SidebarLeftIcon,
  Clock01Icon,
  Copy01Icon,
  Delete02Icon,
  Download04Icon,
  FileCodeIcon,
  File01Icon,
  FolderOpenIcon_t,
  File02Icon,
  Folder01Icon,
  Globe02Icon,
  Image01Icon,
  InformationCircleIcon,
  TextBoldIcon,
  LeftToRightListBulletIcon,
  TextItalicIcon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  PinIcon,
  PlusSignIcon,
  Search01Icon,
  Share08Icon,
  Tick02Icon,
  ViewIcon,
} from "./icons";

const AnalyticsIcon = [
  [
    "path",
    {
      d: "M7 17L7 13",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M12 17L12 7",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M17 17L17 11",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M2.5 12C2.5 7.52166 2.5 5.28249 3.89124 3.89124C5.28249 2.5 7.52166 2.5 12 2.5C16.4783 2.5 18.7175 2.5 20.1088 3.89124C21.5 5.28249 21.5 7.52166 21.5 12C21.5 16.4783 21.5 18.7175 20.1088 20.1088C18.7175 21.5 16.4783 21.5 12 21.5C7.52166 21.5 5.28249 21.5 3.89124 20.1088C2.5 18.7175 2.5 16.4783 2.5 12Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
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
const ArrowLeftRightIcon = [
  [
    "path",
    {
      d: "M19.9999 17L3.99994 17",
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
      d: "M17 14C17 14 19.9999 16.2095 19.9999 17C19.9999 17.7906 16.9999 20 16.9999 20",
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
      d: "M4.99994 7L19.9999 7",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M6.99992 4C6.99992 4 3.99995 6.20947 3.99994 7.00002C3.99993 7.79058 6.99994 10 6.99994 10",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const ArrowUp01Icon = [
  [
    "path",
    {
      d: "M17.9998 15C17.9998 15 13.5809 9.00001 11.9998 9C10.4187 8.99999 5.99985 15 5.99985 15",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
];
const ArrowUpDownIcon = [
  [
    "path",
    {
      d: "M7 4V20",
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
      d: "M17 19L17 4",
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
      d: "M10 6.99998C10 6.99998 7.79053 4.00001 6.99998 4C6.20942 3.99999 4 7 4 7",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M20 17C20 17 17.7905 20 17 20C16.2094 20 14 17 14 17",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const Book02Icon = [
  [
    "path",
    {
      d: "M15.5 7H8.5M12.499 11H8.49902",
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
      d: "M20 22H6C4.89543 22 4 21.1046 4 20M4 20C4 18.8954 4.89543 18 6 18H20V6C20 4.11438 20 3.17157 19.4142 2.58579C18.8284 2 17.8856 2 16 2H10C7.17157 2 5.75736 2 4.87868 2.87868C4 3.75736 4 5.17157 4 8V20Z",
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
      d: "M19.5 18C19.5 18 18.5 18.7628 18.5 20C18.5 21.2372 19.5 22 19.5 22",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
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
const CheckListIcon = [
  [
    "path",
    {
      d: "M11 6L21 6",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M11 12L21 12",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M11 18L21 18",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M3 7.39286C3 7.39286 4 8.04466 4.5 9C4.5 9 6 5.25 8 4",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
  [
    "path",
    {
      d: "M3 18.3929C3 18.3929 4 19.0447 4.5 20C4.5 20 6 16.25 8 15",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "4",
    },
  ],
];
const ClipboardIcon = [
  [
    "path",
    {
      d: "M17.0235 3.03358L16.0689 2.77924C13.369 2.05986 12.019 1.70018 10.9555 2.31074C9.89196 2.9213 9.53023 4.26367 8.80678 6.94841L7.78366 10.7452C7.0602 13.4299 6.69848 14.7723 7.3125 15.8298C7.92652 16.8874 9.27651 17.247 11.9765 17.9664L12.9311 18.2208C15.631 18.9401 16.981 19.2998 18.0445 18.6893C19.108 18.0787 19.4698 16.7363 20.1932 14.0516L21.2163 10.2548C21.9398 7.57005 22.3015 6.22768 21.6875 5.17016C21.0735 4.11264 19.7235 3.75295 17.0235 3.03358Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M16.8538 7.43306C16.8538 8.24714 16.1901 8.90709 15.3714 8.90709C14.5527 8.90709 13.889 8.24714 13.889 7.43306C13.889 6.61898 14.5527 5.95904 15.3714 5.95904C16.1901 5.95904 16.8538 6.61898 16.8538 7.43306Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M12 20.9463L11.0477 21.2056C8.35403 21.9391 7.00722 22.3059 5.94619 21.6833C4.88517 21.0608 4.52429 19.6921 3.80253 16.9547L2.78182 13.0834C2.06006 10.346 1.69918 8.97731 2.31177 7.89904C2.84167 6.96631 4 7.00027 5.5 7.00015",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const ColumnDeleteIcon = [
  [
    "path",
    {
      d: "M5.5 3C6.90446 3 7.60669 3 8.11114 3.37919C8.32952 3.54335 8.51702 3.75429 8.66294 3.99997C9 4.56747 9 5.35748 9 6.9375L9 17.0625C9 18.6425 9 19.4325 8.66294 20C8.51702 20.2457 8.32952 20.4566 8.11114 20.6208C7.60669 21 6.90446 21 5.5 21C4.09554 21 3.39331 21 2.88886 20.6208C2.67048 20.4566 2.48298 20.2457 2.33706 20C2 19.4325 2 18.6425 2 17.0625L2 6.9375C2 5.35748 2 4.56747 2.33706 3.99997C2.48298 3.75429 2.67048 3.54335 2.88886 3.37919C3.39331 3 4.09554 3 5.5 3Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M20 11.9375L20 17.0625C20 18.6425 20 19.4325 19.6629 20C19.517 20.2457 19.3295 20.4566 19.1111 20.6208C18.6067 21 17.9045 21 16.5 21C15.0955 21 14.3933 21 13.8889 20.6208C13.6705 20.4566 13.483 20.2457 13.3371 20C13 19.4325 13 18.6425 13 17.0625L13 6.9375C13 5.35748 13 4.56747 13.3371 3.99997",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M22 8.99936L16 3M22 3.00064L16 9",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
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
const Copy02Icon = [
  [
    "path",
    {
      d: "M16.9637 8.98209C16.9613 6.03194 16.9167 4.50384 16.0578 3.45753C15.892 3.25546 15.7067 3.07019 15.5047 2.90436C14.4008 1.99854 12.7609 1.99854 9.48087 1.99854C6.20089 1.99854 4.5609 1.99854 3.45708 2.90436C3.255 3.07018 3.06971 3.25546 2.90387 3.45753C1.99799 4.56128 1.99799 6.20116 1.99799 9.48091C1.99799 12.7607 1.99799 14.4005 2.90387 15.5043C3.0697 15.7063 3.255 15.8916 3.45708 16.0574C4.50346 16.9162 6.03167 16.9608 8.98201 16.9632",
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
      d: "M14.0283 9.02455L16.994 8.98193M14.0143 22.0013L16.9799 21.9586M21.9716 14.0221L21.9436 16.9818M9.01033 14.0357L8.98236 16.9953M11.4873 9.02455C10.6545 9.17371 9.31781 9.32713 9.01033 11.0488M19.4946 21.9586C20.3296 21.8223 21.6685 21.6894 22.0025 19.9726M19.4946 9.02455C20.3274 9.17371 21.6641 9.32713 21.9716 11.0488M11.5 21.9573C10.6672 21.8086 9.33039 21.6559 9.02197 19.9344",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const CreditCardIcon = [
  [
    "path",
    {
      d: "M2 12C2 8.46252 2 6.69377 3.0528 5.5129C3.22119 5.32403 3.40678 5.14935 3.60746 4.99087C4.86213 4 6.74142 4 10.5 4H13.5C17.2586 4 19.1379 4 20.3925 4.99087C20.5932 5.14935 20.7788 5.32403 20.9472 5.5129C22 6.69377 22 8.46252 22 12C22 15.5375 22 17.3062 20.9472 18.4871C20.7788 18.676 20.5932 18.8506 20.3925 19.0091C19.1379 20 17.2586 20 13.5 20H10.5C6.74142 20 4.86213 20 3.60746 19.0091C3.40678 18.8506 3.22119 18.676 3.0528 18.4871C2 17.3062 2 15.5375 2 12Z",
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
      d: "M10 16H11.5",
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
      d: "M14.5 16L18 16",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M2 9H22",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const CursorTextIcon = [
  [
    "path",
    {
      d: "M13 17L11.0714 12.5M3 17L4.92857 12.5M4.92857 12.5L7.02295 7.61311C7.21207 7.17183 7.54728 7 8 7C8.45272 7 8.78793 7.17183 8.97705 7.61311L11.0714 12.5M4.92857 12.5H11.0714",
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
      d: "M16 3.00008C16.8333 2.99261 18 3.50003 18.5 4.50003M18.5 4.50003C19 3.50003 20.1667 3.00005 21 3.00008M18.5 4.50003L18.5 19.5M21 21C20.1667 21.0074 19 20.5 18.5 19.5M18.5 19.5C18 20.5 16.8333 21 16 21M20 12H17",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const DashboardSquare02Icon = [
  [
    "path",
    {
      d: "M10.5 8.75V6.75C10.5 5.10626 10.5 4.28439 10.046 3.73121C9.96291 3.62995 9.87005 3.53709 9.76879 3.45398C9.21561 3 8.39374 3 6.75 3C5.10626 3 4.28439 3 3.73121 3.45398C3.62995 3.53709 3.53709 3.62995 3.45398 3.73121C3 4.28439 3 5.10626 3 6.75V8.75C3 10.3937 3 11.2156 3.45398 11.7688C3.53709 11.8701 3.62995 11.9629 3.73121 12.046C4.28439 12.5 5.10626 12.5 6.75 12.5C8.39374 12.5 9.21561 12.5 9.76879 12.046C9.87005 11.9629 9.96291 11.8701 10.046 11.7688C10.5 11.2156 10.5 10.3937 10.5 8.75Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M7.75 15.5H5.75C5.05222 15.5 4.70333 15.5 4.41943 15.5861C3.78023 15.78 3.28002 16.2802 3.08612 16.9194C3 17.2033 3 17.5522 3 18.25C3 18.9478 3 19.2967 3.08612 19.5806C3.28002 20.2198 3.78023 20.72 4.41943 20.9139C4.70333 21 5.05222 21 5.75 21H7.75C8.44778 21 8.79667 21 9.08057 20.9139C9.71977 20.72 10.22 20.2198 10.4139 19.5806C10.5 19.2967 10.5 18.9478 10.5 18.25C10.5 17.5522 10.5 17.2033 10.4139 16.9194C10.22 16.2802 9.71977 15.78 9.08057 15.5861C8.79667 15.5 8.44778 15.5 7.75 15.5Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M21 17.25V15.25C21 13.6063 21 12.7844 20.546 12.2312C20.4629 12.1299 20.3701 12.0371 20.2688 11.954C19.7156 11.5 18.8937 11.5 17.25 11.5C15.6063 11.5 14.7844 11.5 14.2312 11.954C14.1299 12.0371 14.0371 12.1299 13.954 12.2312C13.5 12.7844 13.5 13.6063 13.5 15.25V17.25C13.5 18.8937 13.5 19.7156 13.954 20.2688C14.0371 20.3701 14.1299 20.4629 14.2312 20.546C14.7844 21 15.6063 21 17.25 21C18.8937 21 19.7156 21 20.2688 20.546C20.3701 20.4629 20.4629 20.3701 20.546 20.2688C21 19.7156 21 18.8937 21 17.25Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M18.25 3H16.25C15.5522 3 15.2033 3 14.9194 3.08612C14.2802 3.28002 13.78 3.78023 13.5861 4.41943C13.5 4.70333 13.5 5.05222 13.5 5.75C13.5 6.44778 13.5 6.79667 13.5861 7.08057C13.78 7.71977 14.2802 8.21998 14.9194 8.41388C15.2033 8.5 15.5522 8.5 16.25 8.5H18.25C18.9478 8.5 19.2967 8.5 19.5806 8.41388C20.2198 8.21998 20.72 7.71977 20.9139 7.08057C21 6.79667 21 6.44778 21 5.75C21 5.05222 21 4.70333 20.9139 4.41943C20.72 3.78023 20.2198 3.28002 19.5806 3.08612C19.2967 3 18.9478 3 18.25 3Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const CurrencyIcon = [
  [
    "path",
    {
      d: "M17.9583 8.38889C17.9583 6.24111 15.2907 4.5 12 4.5C8.7093 4.5 6.04167 6.24111 6.04167 8.38889C6.04167 10.5367 7.66667 11.7222 12 11.7222C16.3333 11.7222 18.5 12.8333 18.5 15.6111C18.5 18.3889 15.5899 19.5 12 19.5C8.41015 19.5 5.5 17.7589 5.5 15.6111",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M12.5 2.5V4.21M12.5 21.5V19.79",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const EraserIcon = [
  [
    "path",
    {
      d: "M8.73792 7.78021L4.84693 11.7574C3.67722 12.953 3.09236 13.5508 3.01263 14.2802C2.99579 14.4343 2.99579 14.5899 3.01263 14.744C3.09236 15.4733 3.67722 16.0711 4.84693 17.2668L4.99601 17.4191C5.62049 18.0575 5.93274 18.3766 6.30638 18.5911C6.5236 18.7157 6.75482 18.8134 6.99505 18.882C7.40827 19 7.85149 19 8.73792 19C9.62436 19 10.0676 19 10.4808 18.882C10.721 18.8134 10.9522 18.7157 11.1695 18.5911C11.5431 18.3766 11.8554 18.0575 12.4798 17.4191L15.3239 14.5121M8.73792 7.78021L12.3199 4.12313C13.7065 2.70754 14.3997 1.99974 15.2627 2C16.1256 2.00026 16.8185 2.70846 18.2042 4.12487L18.9473 4.8845C20.3159 6.28342 21.0002 6.98288 21 7.85008C20.9997 8.71728 20.315 9.41633 18.9456 10.8144L15.3239 14.5121M8.73792 7.78021L15.3239 14.5121",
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
      d: "M10 22L21 22",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const FilterIcon = [
  [
    "path",
    {
      d: "M8.85746 12.5061C6.36901 10.6456 4.59564 8.59915 3.62734 7.44867C3.3276 7.09253 3.22938 6.8319 3.17033 6.3728C2.96811 4.8008 2.86701 4.0148 3.32795 3.5074C3.7889 3 4.60404 3 6.23433 3H17.7657C19.396 3 20.2111 3 20.672 3.5074C21.133 4.0148 21.0319 4.8008 20.8297 6.37281C20.7706 6.83191 20.6724 7.09254 20.3726 7.44867C19.403 8.60062 17.6261 10.6507 15.1326 12.5135C14.907 12.6821 14.7583 12.9567 14.7307 13.2614C14.4837 15.992 14.2559 17.4876 14.1141 18.2442C13.8853 19.4657 12.1532 20.2006 11.226 20.8563C10.6741 21.2466 10.0043 20.782 9.93278 20.1778C9.79643 19.0261 9.53961 16.6864 9.25927 13.2614C9.23409 12.9539 9.08486 12.6761 8.85746 12.5061Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
];
const glyphDe = [
  [
    "path",
    {
      d: "M13 21H12C7.28595 21 4.92893 21 3.46447 19.5355C2 18.0711 2 15.714 2 11V7.94427C2 6.1278 2 5.21956 2.38032 4.53806C2.65142 4.05227 3.05227 3.65142 3.53806 3.38032C4.21956 3 5.1278 3 6.94427 3C8.10802 3 8.6899 3 9.19926 3.19101C10.3622 3.62712 10.8418 4.68358 11.3666 5.73313L12 7M8 7H16.75C18.8567 7 19.91 7 20.6667 7.50559C20.9943 7.72447 21.2755 8.00572 21.4944 8.33329C21.9796 9.05942 21.9992 10.0588 22 12",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M18 13V21M22 17H14",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const GridTableIcon = [
  [
    "path",
    {
      d: "M13 3H11C7.22876 3 5.34315 3 4.17157 4.17157C3 5.34315 3 7.22876 3 11V13C3 16.7712 3 18.6569 4.17157 19.8284C5.34315 21 7.22876 21 11 21H13C16.7712 21 18.6569 21 19.8284 19.8284C21 18.6569 21 16.7712 21 13V11C21 7.22876 21 5.34315 19.8284 4.17157C18.6569 3 16.7712 3 13 3Z",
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
      d: "M9 3V21",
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
      d: "M15 3V21",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M21.0001 9L3.00014 9",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
  [
    "path",
    {
      d: "M21.0001 15L3.00014 15",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "4",
    },
  ],
];
const GridViewIcon = [
  [
    "path",
    {
      d: "M3.88884 9.66294C4.39329 10 5.09552 10 6.49998 10C7.90445 10 8.60668 10 9.11113 9.66294C9.32951 9.51702 9.51701 9.32952 9.66292 9.11114C9.99998 8.60669 9.99998 7.90446 9.99998 6.5C9.99998 5.09554 9.99998 4.39331 9.66292 3.88886C9.51701 3.67048 9.32951 3.48298 9.11113 3.33706C8.60668 3 7.90445 3 6.49998 3C5.09552 3 4.39329 3 3.88884 3.33706C3.67046 3.48298 3.48296 3.67048 3.33705 3.88886C2.99998 4.39331 2.99998 5.09554 2.99998 6.5C2.99998 7.90446 2.99998 8.60669 3.33705 9.11114C3.48296 9.32952 3.67046 9.51702 3.88884 9.66294Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M14.8888 9.66294C15.3933 10 16.0955 10 17.5 10C18.9044 10 19.6067 10 20.1111 9.66294C20.3295 9.51702 20.517 9.32952 20.6629 9.11114C21 8.60669 21 7.90446 21 6.5C21 5.09554 21 4.39331 20.6629 3.88886C20.517 3.67048 20.3295 3.48298 20.1111 3.33706C19.6067 3 18.9044 3 17.5 3C16.0955 3 15.3933 3 14.8888 3.33706C14.6705 3.48298 14.483 3.67048 14.337 3.88886C14 4.39331 14 5.09554 14 6.5C14 7.90446 14 8.60669 14.337 9.11114C14.483 9.32952 14.6705 9.51702 14.8888 9.66294Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M3.88884 20.6629C4.39329 21 5.09552 21 6.49998 21C7.90445 21 8.60668 21 9.11113 20.6629C9.32951 20.517 9.51701 20.3295 9.66292 20.1111C9.99998 19.6067 9.99998 18.9045 9.99998 17.5C9.99998 16.0955 9.99998 15.3933 9.66292 14.8889C9.51701 14.6705 9.32951 14.483 9.11113 14.3371C8.60668 14 7.90445 14 6.49998 14C5.09552 14 4.39329 14 3.88884 14.3371C3.67046 14.483 3.48296 14.6705 3.33705 14.8889C2.99998 15.3933 2.99998 16.0955 2.99998 17.5C2.99998 18.9045 2.99998 19.6067 3.33705 20.1111C3.48296 20.3295 3.67046 20.517 3.88884 20.6629Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M14.8888 20.6629C15.3933 21 16.0955 21 17.5 21C18.9044 21 19.6067 21 20.1111 20.6629C20.3295 20.517 20.517 20.3295 20.6629 20.1111C21 19.6067 21 18.9045 21 17.5C21 16.0955 21 15.3933 20.6629 14.8889C20.517 14.6705 20.3295 14.483 20.1111 14.3371C19.6067 14 18.9044 14 17.5 14C16.0955 14 15.3933 14 14.8888 14.3371C14.6705 14.483 14.483 14.6705 14.337 14.8889C14 15.3933 14 16.0955 14 17.5C14 18.9045 14 19.6067 14.337 20.1111C14.483 20.3295 14.6705 20.517 14.8888 20.6629Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const HardDriveIcon = [
  [
    "path",
    {
      d: "M20.7104 8.70122L21.9186 12.7288C21.9578 12.8592 21.9773 12.9244 21.9879 12.9914L21.9908 13.0118C22 13.079 22 13.147 22 13.2831C22 16.7797 22 18.528 20.9812 19.6669C20.8824 19.7774 20.7774 19.8824 20.6669 19.9812C19.528 21 17.7797 21 14.2831 21H9.71685C6.22026 21 4.47197 21 3.33311 19.9812C3.22259 19.8824 3.11765 19.7774 3.01877 19.6669C2 18.528 2 16.7797 2 13.2831C2 13.147 2 13.079 2.00915 13.0118L2.01215 12.9914C2.02269 12.9244 2.04225 12.8592 2.08136 12.7288L3.28963 8.70122C4.11355 5.95484 4.5255 4.58166 5.5884 3.79083C6.6513 3 8.08495 3 10.9522 3H13.0478C15.9151 3 17.3487 3 18.4116 3.79083C19.4745 4.58166 19.8865 5.95484 20.7104 8.70122Z",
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
      d: "M2 13H22",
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
      d: "M18.125 17H18M14.125 17H14M18.25 17C18.25 17.1381 18.1381 17.25 18 17.25C17.8619 17.25 17.75 17.1381 17.75 17C17.75 16.8619 17.8619 16.75 18 16.75C18.1381 16.75 18.25 16.8619 18.25 17ZM14.25 17C14.25 17.1381 14.1381 17.25 14 17.25C13.8619 17.25 13.75 17.1381 13.75 17C13.75 16.8619 13.8619 16.75 14 16.75C14.1381 16.75 14.25 16.8619 14.25 17Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const Heading01Icon = [
  [
    "path",
    {
      d: "M4 5V19",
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
      d: "M14 5V19",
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
      d: "M17 19H18.5M20 19H18.5M18.5 19V11L17 12",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M4 12L14 12",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const Heading02Icon = [
  [
    "path",
    {
      d: "M3.5 5V19",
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
      d: "M13.5 5V19",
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
      d: "M20.5 19H16.5V18.6907C16.5 18.2521 16.5 18.0327 16.5865 17.8385C16.673 17.6443 16.836 17.4976 17.1621 17.2041L19.7671 14.8596C20.2336 14.4397 20.5 13.8416 20.5 13.214V13C20.5 11.8954 19.6046 11 18.5 11C17.3954 11 16.5 11.8954 16.5 13V13.4",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M3.5 12L13.5 12",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const Heading03Icon = [
  [
    "path",
    {
      d: "M3.5 5V19",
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
      d: "M13.5 5V19",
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
      d: "M16.5 17C16.5 18.1046 17.3954 19 18.5 19C19.6046 19 20.5 18.1046 20.5 17C20.5 15.8954 19.6046 15 18.5 15C19.6046 15 20.5 14.1046 20.5 13C20.5 11.8954 19.6046 11 18.5 11C17.3954 11 16.5 11.8954 16.5 13",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M3.5 12L13.5 12",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const InsertColumnLeftIcon = [
  [
    "path",
    {
      d: "M2.8125 18C3.01415 18.8888 3.34564 19.5638 3.89059 20.1088C5.28184 21.5 7.52101 21.5 11.9994 21.5C16.4777 21.5 18.7169 21.5 20.1081 20.1088C21.4993 18.7175 21.4993 16.4783 21.4993 12C21.4993 7.52166 21.4993 5.28249 20.1081 3.89124C18.7169 2.5 16.4777 2.5 11.9994 2.5C7.52101 2.5 5.28184 2.5 3.89059 3.89124C3.34564 4.4362 3.01415 5.11125 2.8125 6.00001",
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
      d: "M5.5 9L2.5 12L5.5 15M3.5 12L10.5 12",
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
      d: "M15 2.49805L15 21.498",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M21.5 8.49805H15M21.5 15.498H15",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const InsertColumnRightIcon = [
  [
    "path",
    {
      d: "M21.1868 18C20.9852 18.8888 20.6537 19.5638 20.1088 20.1088C18.7175 21.5 16.4783 21.5 12 21.5C7.52166 21.5 5.28249 21.5 3.89124 20.1088C2.5 18.7175 2.5 16.4783 2.5 12C2.5 7.52166 2.5 5.28249 3.89124 3.89124C5.28249 2.5 7.52166 2.5 12 2.5C16.4783 2.5 18.7175 2.5 20.1088 3.89124C20.6537 4.4362 20.9852 5.11125 21.1868 6.00001",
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
      d: "M18.5 9L21.5 12L18.5 15M20.5 12L13.5 12",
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
      d: "M9 2.49805V21.498",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M2.49805 8.49805H8.99805M2.49805 15.498H8.99805",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const InsertRowDownIcon = [
  [
    "path",
    {
      d: "M18 21.1868C18.8888 20.9852 19.5638 20.6537 20.1088 20.1088C21.5 18.7175 21.5 16.4783 21.5 12C21.5 7.52166 21.5 5.28249 20.1088 3.89124C18.7175 2.5 16.4783 2.5 12 2.5C7.52166 2.5 5.28249 2.5 3.89124 3.89124C2.5 5.28249 2.5 7.52166 2.5 12C2.5 16.4783 2.5 18.7175 3.89124 20.1088C4.4362 20.6537 5.11125 20.9852 6.00001 21.1868",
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
      d: "M12 13.5V20.5M9 18.5L12 21.5L15 18.5",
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
      d: "M2.5 9L21.5 9",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M8.5 2.5L8.5 9M15.5 2.5L15.5 9",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const InsertRowUpIcon = [
  [
    "path",
    {
      d: "M18 2.8125C18.8888 3.01415 19.5638 3.34564 20.1088 3.89059C21.5 5.28184 21.5 7.52101 21.5 11.9994C21.5 16.4777 21.5 18.7169 20.1088 20.1081C18.7175 21.4993 16.4783 21.4993 12 21.4993C7.52166 21.4993 5.28249 21.4993 3.89124 20.1081C2.5 18.7169 2.5 16.4777 2.5 11.9993C2.5 7.52101 2.5 5.28184 3.89124 3.89059C4.4362 3.34564 5.11125 3.01415 6.00001 2.8125",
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
      d: "M9 5.5L12 2.5L15 5.5M12 3.5V10.5",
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
      d: "M2.5 15H21.5",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M8.5 21.5L8.5 15M15.5 21.5L15.5 15",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const LeftToRightListNumberIcon = [
  [
    "path",
    {
      d: "M11 6L21 6",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M11 12L21 12",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M11 18L21 18",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M3 15H4.5C4.77879 15 4.91819 15 5.03411 15.0231C5.51014 15.1177 5.88225 15.4899 5.97694 15.9659C6 16.0818 6 16.2212 6 16.5C6 16.7788 6 16.9182 5.97694 17.0341C5.88225 17.5101 5.51014 17.8823 5.03411 17.9769C4.91819 18 4.77879 18 4.5 18C4.22121 18 4.08181 18 3.96589 18.0231C3.48986 18.1177 3.11775 18.4899 3.02306 18.9659C3 19.0818 3 19.2212 3 19.5V20.4C3 20.6828 3 20.8243 3.08787 20.9121C3.17574 21 3.31716 21 3.6 21H6",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
  [
    "path",
    {
      d: "M3 3H4.2C4.36569 3 4.5 3.13431 4.5 3.3V9M4.5 9H3M4.5 9H6",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "4",
    },
  ],
];
const ListViewIcon = [
  [
    "path",
    {
      d: "M2 11.4C2 10.2417 2.24173 10 3.4 10H20.6C21.7583 10 22 10.2417 22 11.4V12.6C22 13.7583 21.7583 14 20.6 14H3.4C2.24173 14 2 13.7583 2 12.6V11.4Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M2 3.4C2 2.24173 2.24173 2 3.4 2H20.6C21.7583 2 22 2.24173 22 3.4V4.6C22 5.75827 21.7583 6 20.6 6H3.4C2.24173 6 2 5.75827 2 4.6V3.4Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M2 19.4C2 18.2417 2.24173 18 3.4 18H20.6C21.7583 18 22 18.2417 22 19.4V20.6C22 21.7583 21.7583 22 20.6 22H3.4C2.24173 22 2 21.7583 2 20.6V19.4Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const Logout01Icon = [
  [
    "path",
    {
      d: "M15.5 8.04045C15.4588 6.87972 15.3216 6.15451 14.8645 5.58671C14.2114 4.77536 13.0944 4.52064 10.8605 4.01121L9.85915 3.78286C6.4649 3.00882 4.76777 2.6218 3.63388 3.51317C2.5 4.40454 2.5 6.1257 2.5 9.56803V14.432C2.5 17.8743 2.5 19.5955 3.63388 20.4868C4.76777 21.3782 6.4649 20.9912 9.85915 20.2171L10.8605 19.9888C13.0944 19.4794 14.2114 19.2246 14.8645 18.4133C15.3216 17.8455 15.4588 17.1203 15.5 15.9595",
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
      d: "M18.5 9.01172C18.5 9.01172 21.5 11.2212 21.5 12.0117C21.5 12.8023 18.5 15.0117 18.5 15.0117M21 12.0117H8.49998",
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
const NoteEditIcon = [
  [
    "path",
    {
      d: "M15.5 2V5M6.5 2V5M11 2V5",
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
      d: "M19 12V10.5C19 7.20017 19 5.55025 17.9749 4.52512C16.9497 3.5 15.2998 3.5 12 3.5H10C6.70017 3.5 5.05025 3.5 4.02513 4.52513C3 5.55025 3 7.20017 3 10.5V15C3 18.2998 3 19.9497 4.02513 20.9749C5.05025 22 6.70017 22 10 22H11",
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
      d: "M7 15H11M7 11H15",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M15.7367 21.6527L14 22L14.3473 20.2633C14.4179 19.9106 14.5913 19.5866 14.8456 19.3323L18.9111 15.2668C19.2668 14.9111 19.8437 14.9111 20.1995 15.2668L20.7332 15.8005C21.0889 16.1563 21.0889 16.7332 20.7332 17.0889L16.6677 21.1544C16.4134 21.4087 16.0894 21.5821 15.7367 21.6527Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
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
const PencilEdit01Icon = [
  [
    "path",
    {
      d: "M15.2141 5.98239L16.6158 4.58063C17.39 3.80646 18.6452 3.80646 19.4194 4.58063C20.1935 5.3548 20.1935 6.60998 19.4194 7.38415L18.0176 8.78591M15.2141 5.98239L6.98023 14.2163C5.93493 15.2616 5.41226 15.7842 5.05637 16.4211C4.70047 17.058 4.3424 18.5619 4 20C5.43809 19.6576 6.94199 19.2995 7.57889 18.9436C8.21579 18.5877 8.73844 18.0651 9.78375 17.0198L18.0176 8.78591M15.2141 5.98239L18.0176 8.78591",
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
      d: "M11 20H17",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const PercentIcon = [
  [
    "path",
    {
      d: "M4 20L20 4",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M8.26777 4.73223C9.24408 5.70854 9.24408 7.29146 8.26777 8.26777C7.29146 9.24408 5.70854 9.24408 4.73223 8.26777C3.75592 7.29146 3.75592 5.70854 4.73223 4.73223C5.70854 3.75592 7.29146 3.75592 8.26777 4.73223Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M19.2678 15.7322C20.2441 16.7085 20.2441 18.2915 19.2678 19.2678C18.2915 20.2441 16.7085 20.2441 15.7322 19.2678C14.7559 18.2915 14.7559 16.7085 15.7322 15.7322C16.7085 14.7559 18.2915 14.7559 19.2678 15.7322Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const PinOffIcon = [
  [
    "path",
    {
      d: "M7.5 8C6.95863 8.1281 6.49932 8.14239 5.99268 8.45891C5.07234 9.03388 4.85108 9.71674 5.08821 10.7612C5.94028 14.5139 9.48599 18.0596 13.2388 18.9117C14.2834 19.1489 14.9661 18.928 15.5416 18.0077C15.8411 17.5288 15.8716 17.0081 16 16.5",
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
      d: "M12 7.79915C12.1776 7.77794 12.3182 7.74034 12.4295 7.68235C13.3997 7.17686 13.9291 5.53361 14.4498 4.60009C14.9311 3.73715 15.1718 3.30567 15.7379 3.10227C16.3041 2.89888 16.6448 3.02205 17.3262 3.26839C18.9197 3.8445 20.1555 5.08032 20.7316 6.6738C20.9779 7.35521 21.1011 7.69591 20.8977 8.26204C20.6943 8.82817 20.2628 9.06884 19.3999 9.55018C18.4608 10.074 16.7954 10.6108 16.2905 11.5898C16.2345 11.6983 16.1978 11.8327 16.1769 12",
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
      d: "M3 21L8 16",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M3 3L21 21",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const Plug01Icon = [
  [
    "path",
    {
      d: "M15.5 2V6M8.5 6V2",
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
      d: "M6.00446 7.61331C5.93719 6.74273 6.63957 6 7.53014 6H16.4699C17.3604 6 18.0628 6.74273 17.9955 7.61331L17.8117 9.99197C17.6796 11.7019 17.1011 13.3498 16.132 14.7773L15.5312 15.6622C14.9638 16.4979 14.0077 17 12.9838 17H11.0162C9.99228 17 9.03617 16.4979 8.46881 15.6622L7.86803 14.7773C6.89885 13.3498 6.32041 11.7019 6.18827 9.99197L6.00446 7.61331Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M12 17V22",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M11 9H13",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const QuoteDownIcon = [
  [
    "path",
    {
      d: "M10 8C10 9.88562 10 10.8284 9.41421 11.4142C8.82843 12 7.88562 12 6 12C4.11438 12 3.17157 12 2.58579 11.4142C2 10.8284 2 9.88562 2 8C2 6.11438 2 5.17157 2.58579 4.58579C3.17157 4 4.11438 4 6 4C7.88562 4 8.82843 4 9.41421 4.58579C10 5.17157 10 6.11438 10 8Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M10 7L10 11.4821C10 15.4547 7.48429 18.8237 4 20",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M22 8C22 9.88562 22 10.8284 21.4142 11.4142C20.8284 12 19.8856 12 18 12C16.1144 12 15.1716 12 14.5858 11.4142C14 10.8284 14 9.88562 14 8C14 6.11438 14 5.17157 14.5858 4.58579C15.1716 4 16.1144 4 18 4C19.8856 4 20.8284 4 21.4142 4.58579C22 5.17157 22 6.11438 22 8Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M22 7L22 11.4821C22 15.4547 19.4843 18.8237 16 20",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const Redo02Icon = [
  [
    "path",
    {
      d: "M12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C15.3313 3 18.2398 4.80989 19.796 7.5",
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
      d: "M20.9991 3V4.27816C20.9991 6.47004 20.9991 7.56599 20.2918 8.16512C19.5846 8.76425 18.5036 8.58408 16.3415 8.22373L14.9991 8",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const RemoveFormattingIcon = [
  [
    "path",
    {
      d: "M3.99219 6.5L4.23786 5.88583C4.6032 4.97248 4.78587 4.5158 5.16679 4.2579C5.54772 4 6.03976 4 7.02385 4C10.8174 4 13.6161 4 17.2987 4C17.7227 4 17.9348 4 18.0894 4.03298C18.877 4.2009 19.3915 4.96078 19.2549 5.75442C19.2281 5.91026 19.1495 6.10684 18.9922 6.5",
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
      d: "M4.49219 20H10.4922",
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
      d: "M12.4922 4L7.49219 20",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M14.9922 15L19.9922 20M14.9922 20L19.9922 15",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
];
const RowDeleteIcon = [
  [
    "path",
    {
      d: "M21 18.5C21 19.9045 21 20.6067 20.6208 21.1111C20.4567 21.3295 20.2457 21.517 20 21.6629C19.4325 22 18.6425 22 17.0625 22L6.9375 22C5.35748 22 4.56747 22 3.99997 21.6629C3.75429 21.517 3.54335 21.3295 3.37919 21.1111C3 20.6067 3 19.9045 3 18.5C3 17.0955 3 16.3933 3.37919 15.8889C3.54335 15.6705 3.75429 15.483 3.99997 15.3371C4.56747 15 5.35748 15 6.9375 15L17.0625 15C18.6425 15 19.4325 15 20 15.3371C20.2457 15.483 20.4567 15.6705 20.6208 15.8889C21 16.3933 21 17.0955 21 18.5Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M12.0625 4L6.9375 4C5.35748 4 4.56747 4 3.99997 4.33706C3.75429 4.48298 3.54335 4.67048 3.37919 4.88886C3 5.39331 3 6.09554 3 7.5C3 8.90446 3 9.60669 3.37919 10.1111C3.54335 10.3295 3.75429 10.517 3.99997 10.6629C4.56747 11 5.35748 11 6.9375 11L17.0625 11C18.6425 11 19.4325 11 20 10.6629",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M21 7.99936L15 2M21 2.00064L15 8",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const Scissor01Icon = [
  [
    "path",
    {
      d: "M2.5 12C2.5 7.52166 2.5 5.28249 3.89124 3.89124C5.28249 2.5 7.52166 2.5 12 2.5C16.4783 2.5 18.7175 2.5 20.1088 3.89124C21.5 5.28249 21.5 7.52166 21.5 12C21.5 16.4783 21.5 18.7175 20.1088 20.1088C18.7175 21.5 16.4783 21.5 12 21.5C7.52166 21.5 5.28249 21.5 3.89124 20.1088C2.5 18.7175 2.5 16.4783 2.5 12Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M13.4368 9.55807L10.6 12M10.6 12L7 15M10.6 12L13.4949 14.3865M10.6 12L7 9M16 8.5C16 9.32843 15.3284 10 14.5 10C13.6716 10 13 9.32843 13 8.5C13 7.67157 13.6716 7 14.5 7C15.3284 7 16 7.67157 16 8.5ZM16 15.5C16 16.3284 15.3284 17 14.5 17C13.6716 17 13 16.3284 13 15.5C13 14.6716 13.6716 14 14.5 14C15.3284 14 16 14.6716 16 15.5Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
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
const SortByDown01Icon = [
  [
    "path",
    {
      d: "M15 16.3265L16.409 17.8131C17.159 18.6044 17.534 19 18 19C18.466 19 18.841 18.6044 19.591 17.8131L21 16.3265M18 18.9128L18 14.5377C18 12.3042 18 11.1875 17.5532 10.2028C17.1063 9.21804 16.2659 8.48266 14.585 7.01192L14 6.5",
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
      d: "M3 6.5C3 5.27489 3 4.66233 3.23842 4.1944C3.44815 3.78279 3.78279 3.44815 4.1944 3.23842C4.66233 3 5.27489 3 6.5 3C7.72511 3 8.33767 3 8.8056 3.23842C9.21721 3.44815 9.55185 3.78279 9.76158 4.1944C10 4.66233 10 5.27489 10 6.5C10 7.72511 10 8.33767 9.76158 8.8056C9.55185 9.21721 9.21721 9.55185 8.8056 9.76158C8.33767 10 7.72511 10 6.5 10C5.27489 10 4.66233 10 4.1944 9.76158C3.78279 9.55185 3.44815 9.21721 3.23842 8.8056C3 8.33767 3 7.72511 3 6.5Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M3 17.5C3 16.2749 3 15.6623 3.23842 15.1944C3.44815 14.7828 3.78279 14.4481 4.1944 14.2384C4.66233 14 5.27489 14 6.5 14C7.72511 14 8.33767 14 8.8056 14.2384C9.21721 14.4481 9.55185 14.7828 9.76158 15.1944C10 15.6623 10 16.2749 10 17.5C10 18.7251 10 19.3377 9.76158 19.8056C9.55185 20.2172 9.21721 20.5519 8.8056 20.7616C8.33767 21 7.72511 21 6.5 21C5.27489 21 4.66233 21 4.1944 20.7616C3.78279 20.5519 3.44815 20.2172 3.23842 19.8056C3 19.3377 3 18.7251 3 17.5Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const SortByUp01Icon = [
  [
    "path",
    {
      d: "M14.9998 7.67356L16.4088 6.187C17.1588 5.39573 17.5338 5.00009 17.9998 5.00009C18.4658 5.00009 18.8408 5.39573 19.5908 6.18701L20.9998 7.67356M17.9998 5.08732L17.9998 9.46241C17.9998 11.6959 17.9998 12.8126 17.553 13.7973C17.1061 14.7821 16.2657 15.5174 14.5849 16.9882L13.9998 17.5001",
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
      d: "M3 6.5C3 5.27489 3 4.66233 3.23842 4.1944C3.44815 3.78279 3.78279 3.44815 4.1944 3.23842C4.66233 3 5.27489 3 6.5 3C7.72511 3 8.33767 3 8.8056 3.23842C9.21721 3.44815 9.55185 3.78279 9.76158 4.1944C10 4.66233 10 5.27489 10 6.5C10 7.72511 10 8.33767 9.76158 8.8056C9.55185 9.21721 9.21721 9.55185 8.8056 9.76158C8.33767 10 7.72511 10 6.5 10C5.27489 10 4.66233 10 4.1944 9.76158C3.78279 9.55185 3.44815 9.21721 3.23842 8.8056C3 8.33767 3 7.72511 3 6.5Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M3 17.5C3 16.2749 3 15.6623 3.23842 15.1944C3.44815 14.7828 3.78279 14.4481 4.1944 14.2384C4.66233 14 5.27489 14 6.5 14C7.72511 14 8.33767 14 8.8056 14.2384C9.21721 14.4481 9.55185 14.7828 9.76158 15.1944C10 15.6623 10 16.2749 10 17.5C10 18.7251 10 19.3377 9.76158 19.8056C9.55185 20.2172 9.21721 20.5519 8.8056 20.7616C8.33767 21 7.72511 21 6.5 21C5.27489 21 4.66233 21 4.1944 20.7616C3.78279 20.5519 3.44815 20.2172 3.23842 19.8056C3 19.3377 3 18.7251 3 17.5Z",
      stroke: "currentColor",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const Sorting05Icon = [
  [
    "path",
    {
      d: "M11 10L18 10",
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
      d: "M11 14H16",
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
      d: "M11 18H14",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M11 6H21",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
    },
  ],
  [
    "path",
    {
      d: "M7 18.8125C6.60678 19.255 5.56018 21 5 21M3 18.8125C3.39322 19.255 4.43982 21 5 21M5 21L5 15",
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
      d: "M3 5.1875C3.39322 4.74501 4.43982 3 5 3M7 5.1875C6.60678 4.74501 5.56018 3 5 3M5 3L5 9",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "5",
    },
  ],
];
const SortingZA01Icon = [
  [
    "path",
    {
      d: "M4 3H8.42109C9.35119 3 9.81624 3 9.94012 3.28013C10.064 3.56026 9.74755 3.89632 9.11466 4.56842L5.47691 8.43158C4.84402 9.10368 4.52757 9.43974 4.65145 9.71987C4.77533 10 5.24038 10 6.17048 10H10",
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
      d: "M4 21L6.10557 16.3053C6.49585 15.4351 6.69098 15 7 15C7.30902 15 7.50415 15.4351 7.89443 16.3053L10 21",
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
      d: "M17.5 20V3.99999M17.5 20C16.7998 20 15.4915 18.0057 15 17.5M17.5 20C18.2002 20 19.5085 18.0057 20 17.5",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const SourceCodeIcon = [
  [
    "path",
    {
      d: "M17 8L18.8398 9.85008C19.6133 10.6279 20 11.0168 20 11.5C20 11.9832 19.6133 12.3721 18.8398 13.1499L17 15",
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
      d: "M7 8L5.16019 9.85008C4.38673 10.6279 4 11.0168 4 11.5C4 11.9832 4.38673 12.3721 5.16019 13.1499L7 15",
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
      d: "M14.5 4L9.5 20",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const SquareArrowUpRight02Icon = [
  [
    "path",
    {
      d: "M20.302 4.25276C21.5 5.6554 21.5 7.77027 21.5 12C21.5 16.2297 21.5 18.3446 20.302 19.7472C20.1319 19.9464 19.9464 20.1319 19.7472 20.302C18.3446 21.5 16.2297 21.5 12 21.5C7.77027 21.5 5.6554 21.5 4.25276 20.302C4.05358 20.1319 3.86808 19.9464 3.69797 19.7472C2.5 18.3446 2.5 16.2297 2.5 12C2.5 7.77027 2.5 5.6554 3.69797 4.25276C3.86808 4.05358 4.05358 3.86808 4.25276 3.69797C5.6554 2.5 7.77027 2.5 12 2.5C16.2297 2.5 18.3446 2.5 19.7472 3.69797C19.9464 3.86808 20.1319 4.05358 20.302 4.25276Z",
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
      d: "M15 9L8 16",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "path",
    {
      d: "M10 8.11274C10 8.11274 14.8288 7.70569 15.5615 8.43847C16.2943 9.17125 15.8872 14 15.8872 14",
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
const Table01Icon = [
  [
    "path",
    {
      d: "M20 10C20 10 22.375 11.8222 21.375 14.6667C20.375 17.5111 21.375 19.4074 22 20M20 10H4M20 10V4M4 10C4 10 1.625 11.8222 2.625 14.6667C3.625 17.5111 2.625 19.4074 2 20M4 10V4M22 4H20.75H20M2 4H3.25H4M4 4H20",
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
      d: "M11 7H13",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const TextFontIcon = [
  [
    "path",
    {
      d: "M14 19L11.1069 10.7479C9.76348 6.91597 9.09177 5 8 5C6.90823 5 6.23652 6.91597 4.89309 10.7479L2 19M4.5 12H11.5",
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
      d: "M21.9692 13.9392V18.4392M21.9692 13.9392C22.0164 13.1161 22.0182 12.4891 21.9194 11.9773C21.6864 10.7709 20.4258 10.0439 19.206 9.89599C18.0385 9.75447 17.1015 10.055 16.1535 11.4363M21.9692 13.9392L19.1256 13.9392C18.6887 13.9392 18.2481 13.9603 17.8272 14.0773C15.2545 14.7925 15.4431 18.4003 18.0233 18.845C18.3099 18.8944 18.6025 18.9156 18.8927 18.9026C19.5703 18.8724 20.1955 18.545 20.7321 18.1301C21.3605 17.644 21.9692 16.9655 21.9692 15.9392V13.9392Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const TextNumberSignIcon = [
  [
    "path",
    {
      d: "M2 20V7.02172C2 5.10465 2 4.00007 2.4389 4.00007C2.95995 4.00007 3.33531 4.66033 4.25033 6.27292L10.7497 17.7271C11.6647 19.3397 12.0233 20 12.5611 20C13 20 13 18.8954 13 16.9784V4",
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
      d: "M16 13L22 13",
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
      d: "M16.5806 4.58081C17.3546 3.80672 20.6454 3.80672 21.4194 4.58081C22.1935 5.35489 22.1935 8.6456 21.4194 9.41968C20.6454 10.1938 17.3546 10.1938 16.5806 9.41968C15.8065 8.6456 15.8065 5.35489 16.5806 4.58081Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const TextSelectionIcon = [
  [
    "path",
    {
      d: "M2.99792 3.02212C5.19555 2.97 6.26962 2.90514 6.99792 4.51533M6.99792 4.51533C7.55517 3.2634 8.38712 2.90727 10.9979 3.02212M6.99792 4.51533V18.9497M6.99792 18.9497C7.22891 20.6878 8.13357 21.1034 10.9979 20.9406M6.99792 18.9497C6.6944 20.7313 5.77226 21.1738 2.99792 20.9406M3.99792 11.9814H9.99792",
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
      d: "M20.9698 15.9631V20.4428M20.9698 15.9631C21.017 15.1437 21.0187 14.5196 20.92 14.0101C20.6874 12.8091 19.4287 12.0854 18.2108 11.9382C17.0451 11.7973 16.1094 12.0965 15.1629 13.4715M20.9698 15.9631L18.1305 15.9631C17.6943 15.9631 17.2543 15.9841 16.834 16.1006C14.2653 16.8125 14.4536 20.404 17.0299 20.8467C17.316 20.8959 17.6082 20.9169 17.8979 20.904C18.5745 20.8739 19.1988 20.5481 19.7345 20.135C20.3621 19.6511 20.9698 18.9757 20.9698 17.9541V15.9631Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const TextStrikethroughIcon = [
  [
    "path",
    {
      d: "M4 12H20",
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
      d: "M17.5 7.66667C17.5 5.08934 15.0376 3 12 3C8.96243 3 6.5 5.08934 6.5 7.66667C6.5 8.15279 6.55336 8.59783 6.6668 9M6 16.3333C6 18.9107 8.68629 21 12 21C15.3137 21 18 19.6667 18 16.3333C18 13.9404 16.9693 12.5782 14.9079 12",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const TextIcon = [
  [
    "path",
    {
      d: "M15 21.001H9",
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
      d: "M12 3.00001V21.0008M12 3.00001C13.3874 3.00001 15.1695 3.03055 16.5884 3.17649C17.1885 3.2382 17.4886 3.26906 17.7541 3.37791C18.3066 3.60429 18.7518 4.10063 18.9194 4.67681C19 4.95382 19 5.26992 19 5.90215M12 3.00001C10.6126 3.00001 8.83047 3.03055 7.41161 3.17649C6.8115 3.2382 6.51144 3.26906 6.24586 3.37791C5.69344 3.60429 5.24816 4.10063 5.08057 4.67681C5 4.95382 5 5.26992 5 5.90215",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const UnderlineIcon = [
  [
    "path",
    {
      d: "M5.5 3V11.5C5.5 15.0899 8.41015 18 12 18C15.5899 18 18.5 15.0899 18.5 11.5V3",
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
      d: "M3 21H21",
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
const Undo02Icon = [
  [
    "path",
    {
      d: "M12 21C16.9706 21 21 16.9706 21 12C21 7.02944 16.9706 3 12 3C8.66873 3 5.76018 4.80989 4.20404 7.5",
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
      d: "M3 3V4.27816C3 6.47004 3 7.56599 3.70725 8.16512C4.4145 8.76425 5.49553 8.58408 7.6576 8.22373L9 8",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const UserAdd01Icon = [
  [
    "path",
    {
      d: "M3 20.5002C3.28417 16.8058 6.3 13.7193 10.0008 13.5379C10.3134 13.5226 10.6446 13.5097 11 13.5L11.995 13.5663C12.6939 13.6129 13.3665 13.7543 14 13.9777",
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
      d: "M18 15.5V21.5M21 18.5L15 18.5",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
  [
    "circle",
    {
      cx: "11",
      cy: "6.5",
      r: "4",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
];
const UserMultiple02Icon = [
  [
    "path",
    {
      d: "M18.5 7C18.5 9.20914 16.7091 11 14.5 11C12.2909 11 10.5 9.20914 10.5 7C10.5 4.79086 12.2909 3 14.5 3C16.7091 3 18.5 4.79086 18.5 7Z",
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
      d: "M8 11C6.34315 11 5 9.65685 5 8C5 6.34315 6.34315 5 8 5",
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
      d: "M14.5 14C9.8125 14 7 16.5 7 19C7 20.1046 7.83947 21 8.875 21H20.125C21.1605 21 22 20.1046 22 19C22 16.5 19.1875 14 14.5 14Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "2",
    },
  ],
  [
    "path",
    {
      d: "M4 19.9992H3.5C2.67157 19.9992 2 19.2317 2 18.2849C2 16.673 3.27307 15.0612 5.5 14.3613",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "3",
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
const mt = [
  {
    label: "English",
    flag: "gb",
  },
  {
    label: "Deutsch",
    flag: "de",
  },
  {
    label: "Français",
    flag: "fr",
  },
  {
    label: "Español",
    flag: "es",
  },
];
const Flag = ({ code }) => (
  <svg className="ui-as-flag" viewBox="0 0 20 14" aria-hidden="true">
    {code === "de" && (
      <>
        <rect width="20" height="4.67" fill="#1f1f1f" />
        <rect y="4.67" width="20" height="4.67" fill="#dd0000" />
        <rect y="9.33" width="20" height="4.67" fill="#ffce00" />
      </>
    )}
    {code === "fr" && (
      <>
        <rect width="6.67" height="14" fill="#002395" />
        <rect x="6.67" width="6.67" height="14" fill="#ffffff" />
        <rect x="13.33" width="6.67" height="14" fill="#ed2939" />
      </>
    )}
    {code === "es" && (
      <>
        <rect width="20" height="14" fill="#aa151b" />
        <rect y="3.5" width="20" height="7" fill="#f1bf00" />
      </>
    )}
    {code === "gb" && (
      <>
        <rect width="20" height="14" fill="#012169" />
        <path d="M0 0 20 14M20 0 0 14" stroke="#ffffff" strokeWidth="2.8" />
        <path d="M0 0 20 14M20 0 0 14" stroke="#c8102e" strokeWidth="1" />
        <path d="M10 0v14M0 7h20" stroke="#ffffff" strokeWidth="4.2" />
        <path d="M10 0v14M0 7h20" stroke="#c8102e" strokeWidth="2.4" />
      </>
    )}
  </svg>
);
const gt = [
  {
    label: "New chat",
    icon: PencilEdit02Icon,
  },
  {
    label: "Folders",
    icon: Folder01Icon,
  },
  {
    label: "Integrations",
    icon: DashboardSquare02Icon,
  },
];
const defaultProjects = ["Q3 Campaign", "Brand assets", "Hiring", "Research"];
const vt = [
  {
    id: "workspace",
    title: "Set up your workspace",
    tasks: [
      {
        id: "name",
        label: "Name your workspace",
        done: true,
      },
      {
        id: "invite",
        label: "Invite your teammates",
      },
      {
        id: "connect",
        label: "Connect your first app",
      },
    ],
  },
  {
    id: "work",
    title: "Start working",
    tasks: [
      {
        id: "folder",
        label: "Create a folder",
      },
      {
        id: "chat",
        label: "Start your first chat",
      },
      {
        id: "upload",
        label: "Upload a file",
      },
    ],
  },
  {
    id: "profile",
    title: "Make it yours",
    tasks: [
      {
        id: "avatar",
        label: "Add a profile picture",
      },
      {
        id: "notify",
        label: "Choose your notifications",
      },
    ],
  },
];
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
const Ct = (e) => (e >= 100 ? "All done!" : e >= 60 ? "Almost there!" : e > 0 ? "Great start!" : "Let's go!");
function AppShell({
  children,
  active,
  onNavigate,
  workspace = "herdgate",
  workspaceMeta = "",
  user = {
    name: "",
  },
  nav: s = gt,
  projects = defaultProjects,
  groups,
  chats,
  chatsLoading,
  onOpenChat,
  setup = vt,
  sidebarWidth,
  workArea,
  panel,
  panelTitle = "Workspace",
  panelHeading,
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
  sideCards = true,
  className,
  layout,
  rail,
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
  const [ae, oe] = useState(2);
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
  const Te = rn(workArea) ? workArea : null;
  const Ee = useWorkArea(
    Te
      ? undefined
      : (workArea ?? {
          tabs: [
            {
              id: "panel",
              title: panelTitle,
              label: panelHeading,
              content: panel,
            },
          ],
          newTab: false,
        }),
  );
  const V = Te ?? (workArea || panel ? Ee : null);
  const H = V?.state.tabs.length ?? 0;
  const ke = V?.state.reveal ?? 0;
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
  const G = P && !U && !rail;
  const Ve = U ? !W : false;
  const [Ue, We] = useState(null);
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
  useEffect(() => {
    if (ke) {
      B(true);
    }
  }, [ke]);
  const qe = useRef(H);
  const Xe = useRef(false);
  useEffect(() => {
    const e = qe.current;
    qe.current = H;
    if (!(!V || e === 0 || H > 0)) {
      Xe.current = true;
      B(false);
    }
  }, [H]);
  useEffect(() => {
    if (!z && Xe.current) {
      Xe.current = false;
      Me.current?.querySelector(":scope > .ui-as-panel-open")?.focus({
        preventScroll: true,
      });
    }
  }, [z]);
  const Ze = () => {
    if (V && V.state.tabs.length === 0) {
      V.state.reset();
    }
    B(true);
  };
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
            icon: FolderOpenIcon_t,
          }))),
    ].map((e, t) => ({
      id: `go:${t}:${e.label}`,
      label: e.label,
      icon: <Icon icon={e.icon} size={16} />,
    })),
  };
  // Fork O2: when `commands` is passed, never leak upstream demo `commandGroups`.
  const it = customCommands !== undefined ? customCommands : commandGroups.map((e) => (e.id === "go" ? rt : e));
  const [q, at] = useState("closed");
  const ot = q === "open";
  const st = (e) => {
    const t = document.activeElement;
    if (((pt.current = !!t && (t === document.body || !!lt.current?.contains(t))), e)) return at("open");
    at((e) => (e === "open" ? "closing" : e));
  };
  useEffect(() => {
    if (q !== "closing") return;
    const e = window.setTimeout(() => at("closed"), 420);
    return () => window.clearTimeout(e);
  }, [q]);
  const lt = useRef(null);
  const pt = useRef(false);
  useEffect(() => {
    const e = lt.current;
    if (e) {
      if (q === "open" && pt.current) {
        Rt(e)?.focus({
          preventScroll: true,
        });
      }
      if (q === "closed" && pt.current) {
        e.querySelector(".ui-as-steps")?.focus({
          preventScroll: true,
        });
      }
      if (q !== "closing") {
        pt.current = false;
      }
    }
  }, [q]);
  const [Z, wt] = useState(0);
  const [Et, Dt] = useState(0);
  useLayoutEffect(() => {
    const e = lt.current;
    if (e) {
      wt(e.offsetHeight);
      if (q === "closed") {
        Dt(e.offsetHeight);
      }
    }
  }, [q]);
  useLayoutEffect(() => {
    const e = lt.current;
    if (!e) return;
    const t = () => wt(e.offsetHeight);
    t();
    const n = new ResizeObserver(t);
    n.observe(e);
    return () => n.disconnect();
  }, []);
  useEffect(() => {
    if (!ot) return;
    const e = (e) => e.key === "Escape" && st(false);
    document.addEventListener("keydown", e);
    return () => document.removeEventListener("keydown", e);
  }, [ot]);
  useEffect(() => {
    if (!W || q !== "closed") return;
    const e = (e) => e.key === "Escape" && Be(false);
    document.addEventListener("keydown", e);
    return () => document.removeEventListener("keydown", e);
  }, [W, q]);
  useEffect(() => {
    if (!U || !z) return;
    const e = (e) => e.key === "Escape" && B(false);
    document.addEventListener("keydown", e);
    return () => document.removeEventListener("keydown", e);
  }, [U, z]);
  const [Ot, kt] = useState(() => setup.flatMap((e) => e.tasks.filter((e) => e.done).map((e) => e.id)));
  const At = setup.reduce((e, t) => e + t.tasks.length, 0);
  const jt = At ? Math.round((Ot.length / At) * 100) : 0;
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
        className={rail ? "ui-as-user-menu ui-as-rail__account" : "ui-as-user-menu"}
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
            aria-label={rail ? Nt || "Account" : undefined}
            title={G || rail ? Nt || "Account" : undefined}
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
  const $t = [
    {
      label: "All projects",
      icon: GridViewIcon,
      checked: !Ue,
      onSelect: () => We(null),
    },
    ...projects.map((e, t) => ({
      label: e,
      icon: FolderOpenIcon_t,
      checked: Ue === e,
      divider: t === 0,
      onSelect: () => We(e),
    })),
    {
      label: "New project",
      icon: glyphDe,
      divider: true,
      onSelect: () => K("New project"),
    },
  ];
  const en = rail && (
    <header className="ui-as-side__head">
      <ShellMenu
        className="ui-as-project-menu"
        title="Projects"
        items={$t}
        trigger={({ open, toggle }) => (
          <button
            className="ui-as-side__workspace"
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={toggle}
          >
            <span className="ui-as-side__name" title={Ue ?? "All projects"}>
              {Ue ?? "All projects"}
            </span>
            <Icon icon={ArrowDown01Icon} size={13} />
          </button>
        )}
      />
      <span className="ui-as-side__tools">
        <button
          ref={et}
          className="ui-as-icon-btn"
          type="button"
          aria-label="Search"
          aria-keyshortcuts="Meta+K"
          aria-haspopup="dialog"
          aria-expanded={Qe}
          title="Search ⌘K"
          onClick={() => $e(true)}
        >
          <Icon icon={Search01Icon} size={16} />
        </button>
        {U && (
          <button className="ui-as-icon-btn" type="button" aria-label="Close sidebar" onClick={() => Be(false)}>
            <Icon icon={SidebarLeftIcon} size={16} />
          </button>
        )}
      </span>
    </header>
  );
  const tn = (e, t) => (
    <button
      key={`${t}-${e.label}`}
      type="button"
      className="ui-as-rail__item"
      aria-label={e.label}
      title={e.label}
      aria-current={rail?.active === e.label ? "page" : undefined}
      onClick={() => K(e.label)}
    >
      <Icon icon={e.icon} size={18} />
      {!!e.count && e.count > 0 && <span className="ui-as-rail__dot" aria-hidden="true" />}
    </button>
  );
  const nn = rail && (
    <nav className="ui-as-rail" aria-label="Apps">
      <ShellMenu
        className="ui-as-rail__ws"
        items={Jt}
        trigger={({ open, toggle }) => (
          <button
            className="ui-as-rail__logo"
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={Mt}
            title={Mt}
            onClick={toggle}
          >
            {xt(Mt).toUpperCase()}
          </button>
        )}
      />
      <span className="ui-as-rail__line" aria-hidden="true" />
      {rail.items.map(tn)}
      <span className="ui-as-rail__spacer" />
      {rail.bottom?.map(tn)}
      {Qt}
    </nav>
  );
  const sn = (
    <>
      {rail ? (
        en
      ) : (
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
        </>
      )}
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
            ) : chats ? null : (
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
                    <Icon icon={FolderOpenIcon_t} size={16} />
                    <span className="ui-as-side__text" title={e}>
                      {e}
                    </span>
                  </button>
                ))}
              </>
            )}
            {chats && chatsLoading ? (
              <ChatsSkeleton />
            ) : (
              chats && (
                <ChatRow
                  key={Ue ?? "all"}
                  chats={Ue ? chats.filter((e) => e.folder === Ue) : chats}
                  projects={Ue ? [Ue] : projects}
                  loose={!Ue}
                  rail={G}
                  active={active}
                  side={Ne}
                  app={Me}
                  onOpen={(e) => (onOpenChat ? onOpenChat(e) : K(e.title))}
                  onOpenFolder={K}
                />
              )
            )}
          </>
        )}
      </nav>
      <div className="ui-as-side__foot">
        {sidebarFooter}
        {!back && sideCards && ae > 0 && (
          <div className="ui-as-news" data-count={ae}>
            <div className="ui-as-news__card ui-as-news__card--back" aria-hidden="true">
              <span className="ui-as-news__kicker">
                {"New in "}
                {Mt}
              </span>
              <Icon icon={SidebarLeftIcon_r} size={13} />
            </div>
            <div className="ui-as-news__card">
              <div className="ui-as-news__top">
                <span className="ui-as-news__kicker">
                  {"New in "}
                  {Mt}
                </span>
                <button
                  type="button"
                  className="ui-as-news__close"
                  aria-label="Dismiss"
                  onClick={() => {
                    if (ae === 1) {
                      zt(Me.current?.querySelector(".ui-as-steps, .ui-as-user"));
                    }
                    oe((e) => e - 1);
                  }}
                >
                  <Icon icon={SidebarLeftIcon_r} size={13} />
                </button>
              </div>
              <b className="ui-as-news__title">{ae > 1 ? "Shared folders" : "Scheduled chats"}</b>
              <button type="button" className="ui-as-news__more">
                Full changelog
                <Icon icon={ArrowRight01Icon} size={13} />
              </button>
            </div>
          </div>
        )}
        {!back && sideCards && At > 0 && (
          <div
            className="ui-as-guide-slot"
            style={
              Et
                ? {
                    height: Et,
                  }
                : undefined
            }
          >
            <div
              className="ui-as-guide"
              data-open={q !== "closed" || undefined}
              data-state={q}
              style={{
                height: (q === "open" ? Z : Et) || undefined,
              }}
            >
              <div ref={lt} className="ui-as-guide__inner">
                {q === "closed" ? (
                  <button
                    key={"summary"}
                    type="button"
                    className="ui-as-steps ui-as-guide__content"
                    aria-expanded={false}
                    onClick={() => st(true)}
                  >
                    <span className="ui-as-steps__title">
                      Getting started
                      <Icon icon={ArrowRight01Icon} size={13} />
                    </span>
                    <span className="ui-as-steps__sub">
                      {jt}
                      {"% done · "}
                      <span className="ui-as-steps__cheer">{Ct(jt)}</span>
                    </span>
                    <span className="ui-as-steps__bar">
                      <i
                        style={{
                          width: `${Math.max(jt, 4)}%`,
                        }}
                      />
                    </span>
                  </button>
                ) : (
                  <div key={"guide"} className="ui-as-guide__content">
                    <SetupGuide
                      title="Getting started"
                      groups={setup.map((e) => ({
                        ...e,
                        tasks: e.tasks.map((e) => ({
                          ...e,
                          done: Ot.includes(e.id),
                        })),
                      }))}
                      onChange={kt}
                      onClose={() => st(false)}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        {!rail && Qt}
      </div>
    </>
  );
  return (
    <Compon.Provider value={V}>
      <div
        ref={Me}
        className={["ui-as", "ui-as-app", className].filter(Boolean).join(" ")}
        style={{
          "--side-w": `${de}px`,
          "--panel-w": `${Se}px`,
        }}
        data-collapsed={G || undefined}
        data-rail={rail ? "" : undefined}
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
          {rail ? (
            <>
              {nn}
              <div className="ui-as-side__col">{sn}</div>
            </>
          ) : (
            sn
          )}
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
                  {panelHeader ?? <Bar ws={V} label={panelTitle} />}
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
                  {panelHeader !== undefined ? panel : <Pane ws={V} />}
                </div>
              </>
            )}
          </aside>
        )}
      </div>
    </Compon.Provider>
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
function rovingKey(e, t, n, r) {
  const i = {
    ArrowRight: 1,
    ArrowDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
  }[e.key];
  const a = t.indexOf(n);
  const o = i
    ? t[(a + i + t.length) % t.length]
    : e.key === "Home"
      ? t[0]
      : e.key === "End"
        ? t[t.length - 1]
        : undefined;
  if (o !== undefined) {
    e.preventDefault();
    r(o);
    [...e.currentTarget.querySelectorAll('[role="tab"], [role="radio"]')][t.indexOf(o)]?.focus();
  }
}
function Tabs({ items, value, defaultValue, onChange, controls }) {
  const [a, o] = useControllable(value, defaultValue ?? items[0], onChange);
  const s = useRef(null);
  const [c, l] = useState(null);
  useLayoutEffect(() => {
    const e = s.current?.querySelector('[aria-selected="true"]');
    if (e) {
      l({
        x: e.offsetLeft,
        w: e.offsetWidth,
      });
    }
  }, [a, items.join("|")]);
  return (
    <div ref={s} className="ui-as-tabs" role="tablist" onKeyDown={(t) => rovingKey(t, items, a, o)}>
      {c && (
        <span
          className="ui-as-tabs__pill"
          style={{
            transform: `translateX(${c.x}px)`,
            width: c.w,
          }}
          aria-hidden="true"
        />
      )}
      {items.map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={a === t}
          aria-controls={controls?.(t)}
          tabIndex={a === t || !items.includes(a) ? 0 : -1}
          className="ui-as-tabs__tab"
          onClick={() => o(t)}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
function BarPick({ children, onClick }) {
  return (
    <button
      type="button"
      className="ui-as-bar__pick"
      title={typeof children == "string" ? children : undefined}
      onClick={onClick}
    >
      <span>{children}</span>
      <Icon icon={ArrowDown01Icon} size={13} />
    </button>
  );
}
function SortButton({ value, onChange }) {
  const [n, r] = useControllable(value, "asc", onChange);
  return (
    <button
      type="button"
      className="ui-as-tool ui-as-sort"
      data-dir={n}
      aria-label={n === "asc" ? "Sorted A to Z – sort Z to A" : "Sorted Z to A – sort A to Z"}
      title={n === "asc" ? "A–Z" : "Z–A"}
      onClick={() => r(n === "asc" ? "desc" : "asc")}
    >
      <Icon icon={ArrowUpDownIcon} size={15} />
    </button>
  );
}
function ViewToggle({ value, onChange }) {
  const [n, r] = useControllable(value, "grid", onChange);
  return (
    <div
      className="ui-as-view"
      role="radiogroup"
      aria-label="View"
      data-view={n}
      onKeyDown={(e) => rovingKey(e, ["grid", "list"], n, r)}
    >
      <span className="ui-as-view__pill" aria-hidden="true" />
      {[
        ["grid", GridViewIcon, "Grid"],
        ["list", LeftToRightListBulletIcon, "List"],
      ].map(([e, t, i]) => (
        <button
          key={e}
          type="button"
          role="radio"
          aria-checked={n === e}
          tabIndex={n === e ? 0 : -1}
          aria-label={i}
          className="ui-as-view__btn"
          onClick={() => r(e)}
        >
          <Icon icon={t} size={15} />
        </button>
      ))}
    </div>
  );
}
function SearchField({ placeholder, width = 175, value, onChange }) {
  const [i, a] = useControllable(value, "", onChange);
  return (
    <span
      className="ui-as-search"
      style={{
        width,
      }}
    >
      <TextField
        type="search"
        size="sm"
        prefix={<Icon icon={Search01Icon} size={15} />}
        placeholder={placeholder}
        aria-label={placeholder}
        value={i}
        onChange={(e) => a(e.target.value)}
        clearable={true}
        onClear={() => a("")}
      />
    </span>
  );
}
function ShellPopover({ open, onClose, children, align = "start", side = "bottom", className }) {
  return (
    <Popover
      open={open}
      onClose={onClose}
      unstyled={true}
      side={side}
      align={side === "right" ? "end" : align}
      offset={side === "right" ? 12 : 6}
      className={["ui-as-popover", className].filter(Boolean).join(" ")}
    >
      {children}
    </Popover>
  );
}
const Pt = (e) =>
  e ? [...e.querySelectorAll(':scope > [role^="menuitem"], :scope > .ui-as-menu__sub > [role^="menuitem"]')] : [];
function Ft(e) {
  const t = Pt(e);
  (t.find((e) => e.getAttribute("aria-checked") === "true") ?? t[0])?.focus({
    preventScroll: true,
  });
}
function It(e) {
  const t = e.currentTarget;
  const n = Pt(t);
  const r = n.indexOf(document.activeElement);
  const i = document.activeElement?.closest(".ui-as-menu__sub");
  const a = (t) => {
    e.preventDefault();
    e.stopPropagation();
    n[(t + n.length) % n.length]?.focus();
  };
  if (e.key === "ArrowDown") {
    a(r + 1);
  } else {
    if (e.key === "ArrowUp") {
      a(r < 0 ? -1 : r - 1);
    } else {
      if (e.key === "Home") {
        a(0);
      } else {
        if (e.key === "End") {
          a(-1);
        } else {
          if (r >= 0 && i?.parentElement === t && ["ArrowRight", "Enter", " "].includes(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            Ft(i.querySelector('[role="menu"]'));
          } else {
            if (e.key === "ArrowLeft" && t.parentElement?.classList.contains("ui-as-menu__subpanel")) {
              e.preventDefault();
              e.stopPropagation();
              t.closest(".ui-as-menu__sub")?.querySelector(':scope > [role^="menuitem"]')?.focus();
            }
          }
        }
      }
    }
  }
}
function MenuList({ items, onPick }) {
  return (
    <div role="menu" className="ui-as-menu__list" onKeyDown={It}>
      {items.length === 0 && <span className="ui-as-menu__empty">Nothing here yet</span>}
      {items.map((e, n) => {
        const r = (
          <>
            {e.logo ? (
              <span className="ui-as-menu__logo" aria-hidden="true">
                {e.logo}
              </span>
            ) : (
              e.icon && <Icon icon={e.icon} size={15} />
            )}
            <span className="ui-as-menu__label" title={e.label}>
              <span className="ui-as-menu__text">{e.label}</span>
              {e.description && <small>{e.description}</small>}
            </span>
            {e.shortcut && <kbd className="ui-as-menu__kbd">{e.shortcut}</kbd>}
            {e.submenu && <Icon icon={ArrowRight01Icon} size={14} />}
            {e.checked && <Icon icon={Tick02Icon} size={14} />}
          </>
        );
        return (
          <Fragment key={`${n}-${e.label}`}>
            {e.divider && <span className="ui-as-menu__sep" role="separator" />}
            {e.submenu ? (
              <span className="ui-as-menu__sub">
                <button
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  tabIndex={-1}
                  className="ui-as-menu__item"
                  onClick={(e) => {
                    const t = e.currentTarget.parentElement;
                    t?.parentElement
                      ?.querySelectorAll(":scope > .ui-as-menu__sub[data-open]")
                      .forEach((e) => e !== t && e.removeAttribute("data-open"));
                    t?.toggleAttribute("data-open");
                  }}
                >
                  {r}
                </button>
                <span className="ui-as-menu ui-as-menu__subpanel">
                  <MenuList items={e.submenu} onPick={onPick} />
                </span>
              </span>
            ) : (
              <button
                type="button"
                role={e.checked === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={e.checked}
                tabIndex={-1}
                className="ui-as-menu__item"
                data-danger={e.danger || undefined}
                data-rich={e.description ? true : undefined}
                onClick={() => {
                  e.onSelect?.();
                  onPick();
                }}
              >
                {r}
              </button>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
const Rt = (e) =>
  [...e.querySelectorAll("button, [href], input, select, textarea, [tabindex]")].find(
    (e) =>
      e.tabIndex >= 0 && !e.disabled && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden",
  );
const zt = (e) =>
  window.setTimeout(() => {
    const t = document.activeElement;
    if (e?.isConnected && (!t || t === document.body)) {
      e.focus({
        preventScroll: true,
      });
    }
  });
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
function FilterButton({ label, groups, value, onChange, align = "end" }) {
  const [a, o] = useState(false);
  const s = Object.values(value).reduce((e, t) => e + t.length, 0);
  return (
    <span className="ui-as-anchor">
      <button
        type="button"
        className="ui-as-tool ui-as-tool--label"
        aria-expanded={a}
        data-active={s > 0 || undefined}
        onClick={() => o((e) => !e)}
      >
        <Icon icon={FilterIcon} size={15} />
        {label}
        {s > 0 ? <span className="ui-as-tool__count">{s}</span> : <Icon icon={ArrowDown01Icon} size={13} />}
      </button>
      <ShellPopover open={a} onClose={() => o(false)} align={align} className="ui-as-popover--filter">
        <FilterMenu
          groups={groups}
          value={value}
          onChange={onChange}
          defaultOpen={groups.map((e) => e.id)}
          hints={false}
          title={label}
        />
      </ShellPopover>
    </span>
  );
}
function MenuSelect({ value, options, onChange, icon, align = "end", className }) {
  const o = options.find((t) => t.value === value);
  return (
    <DropdownMenu
      align={align}
      className="ui-as-anchor"
      menuClassName="ui-as-popover ui-as-menu"
      items={options.map((t) => ({
        label: t.label,
        checked: t.value === value,
        onSelect: () => onChange(t.value),
      }))}
      trigger={({ open, toggle, triggerProps }) => (
        <button
          {...triggerProps}
          type="button"
          className={["ui-as-tool ui-as-tool--label", className].filter(Boolean).join(" ")}
          aria-expanded={open}
          onClick={() => toggle()}
        >
          {icon && <Icon icon={icon} size={15} />}
          {o?.label}
          <Icon icon={ArrowDown01Icon} size={13} />
        </button>
      )}
    />
  );
}
function useToast() {
  const [e, t] = useState(null);
  useEffect(() => {
    if (!e) return;
    const n = window.setTimeout(() => t(null), 2200);
    return () => window.clearTimeout(n);
  }, [e]);
  return [
    e ? (
      <div key={e.id} className="ui-as-toast" role="status">
        <Icon icon={Tick02Icon} size={14} />
        <span className="ui-as-toast__text">{e.text}</span>
      </div>
    ) : null,
    (e) =>
      t({
        id: Date.now(),
        text: e,
      }),
  ];
}
function SectionHead({ title, count, left, right }) {
  return (
    <div className="ui-as-section-head" data-inline={!left || undefined}>
      <h2 className="ui-as-section-head__title">
        {title}
        {count != null && <span className="ui-as-section-head__count">{count}</span>}
      </h2>
      {(left || right) && (
        <div className="ui-as-toolbar">
          <div className="ui-as-toolbar__left">{left}</div>
          <div className="ui-as-toolbar__right">{right}</div>
        </div>
      )}
    </div>
  );
}
function EmptyState({ title, text, action, icon = File02Icon, bare }) {
  return <BaseEmptyState className="ui-as-empty" title={title} text={text} action={action} icon={icon} bare={bare} />;
}
function Spinner({ size = 14, label, className }) {
  return <BaseSpinner size={size} label={label} className={["ui-as-spin", className].filter(Boolean).join(" ")} />;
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
function Loading({ label = "Loading", className, children }) {
  return (
    <BaseLoading label={label} className={["ui-as-loading", className].filter(Boolean).join(" ")}>
      {children}
    </BaseLoading>
  );
}
function ChatsSkeleton() {
  return (
    <Loading label="Loading chats" className="ui-as-chats-skel">
      {[
        [56, [148]],
        [52, [118, 132, 156, 112, 96, 108]],
        [36, [124, 104]],
      ].map(([e, t], n) => (
        <div key={n} data-skel="">
          <span className="ui-as-side__label">
            <Skeleton width={e} height={8} />
          </span>
          {t.map((e, t) => (
            <span key={t} className="ui-as-side__item">
              <Skeleton width={e} height={10} />
            </span>
          ))}
        </div>
      ))}
    </Loading>
  );
}
function ChatRow({ chats, projects, rail, active, side, app, onOpen, onOpenFolder, loose = true }) {
  const [f, m] = useState(chats);
  const [h, te] = useState(null);
  const [g, _] = useState(null);
  const [v, S] = useState(null);
  const C = (e) =>
    S(
      e === null
        ? null
        : {
            kind: "chat",
            id: e,
          },
    );
  const [w, ne] = useState(null);
  const [T, E] = useState(() =>
    projects.map((e) => ({
      name: e,
      pinned: false,
    })),
  );
  const [re, ie] = useState(() => new Set(projects.slice(0, 1)));
  const [j, N] = useState(null);
  const [ae, oe] = useState(null);
  const se = (e, t) =>
    ie((n) => {
      const r = new Set(n);
      if (t ?? !r.has(e)) {
        r.add(e);
      } else {
        r.delete(e);
      }
      return r;
    });
  const ce = useRef(null);
  const [P, F] = useToast();
  const I = (e, t) =>
    m((n) =>
      n.map((n) =>
        n.id === e
          ? {
              ...n,
              ...t,
            }
          : n,
      ),
    );
  const le = (e) => {
    m((t) => {
      const n = t.filter((t) => t.id !== e.id);
      const r = {
        ...e,
        pinned: !e.pinned,
      };
      const i = r.pinned ? n.filter((e) => e.pinned).length : n.findIndex((e) => !e.pinned);
      n.splice(i < 0 ? n.length : i, 0, r);
      return n;
    });
  };
  const ue = (e) => {
    m((t) => t.filter((t) => t.id !== e.id));
    F(`“${e.title}” archived`);
  };
  const de = (e, t) => {
    navigator.clipboard?.writeText(e).catch(() => {});
    F(t);
  };
  const L = (e, t) => {
    if (v?.kind !== "chat" || v.id === e) return;
    const n = v.id;
    m((r) => {
      const i = r.find((e) => e.id === n);
      const a = r.find((t) => t.id === e);
      if (!i || !a) return r;
      const o = r.filter((e) => e.id !== n);
      const s = o.findIndex((t) => t.id === e) + +!!t;
      o.splice(s, 0, {
        ...i,
        pinned: a.pinned,
        folder: a.pinned ? i.folder : a.folder,
      });
      return o;
    });
  };
  const fe = (e) => {
    if (v?.kind !== "chat") return;
    const t = v.id;
    m((n) => {
      const r = n.find((e) => e.id === t);
      return r
        ? [
            ...n.filter((e) => e.id !== t),
            {
              ...r,
              folder: e,
              pinned: false,
            },
          ]
        : n;
    });
    se(e, true);
  };
  const R = (e, t, n) => {
    if (e !== t) {
      E((r) => {
        const i = r.find((t) => t.name === e);
        const a = r.find((e) => e.name === t);
        if (!i || !a) return r;
        const o = r.filter((t) => t.name !== e);
        o.splice(o.findIndex((e) => e.name === t) + +!!n, 0, {
          ...i,
          pinned: a.pinned,
        });
        return o;
      });
    }
  };
  const pe = (e) =>
    E((t) => {
      const n = t.find((t) => t.name === e);
      if (!n) return t;
      const r = t.filter((t) => t.name !== e);
      const i = {
        ...n,
        pinned: !n.pinned,
      };
      const a = i.pinned ? r.filter((e) => e.pinned).length : r.findIndex((e) => !e.pinned);
      r.splice(a < 0 ? r.length : a, 0, i);
      return r;
    });
  const me = (e, t) => {
    const n = t.trim();
    oe(null);
    if (n && n !== e && !T.some((e) => e.name === n)) {
      E((t) =>
        t.map((t) =>
          t.name === e
            ? {
                ...t,
                name: n,
              }
            : t,
        ),
      );
      m((t) =>
        t.map((t) =>
          t.folder === e
            ? {
                ...t,
                folder: n,
              }
            : t,
        ),
      );
      ie((t) => new Set([...t].map((t) => (t === e ? n : t))));
    }
  };
  const he = (e, t) => {
    const n = f.filter((t) => t.folder === e);
    return [
      {
        label: t ? "Unpin" : "Pin",
        icon: t ? PinOffIcon : PinIcon,
        onSelect: () => pe(e),
      },
      {
        label: "Rename",
        icon: PencilEdit02Icon,
        onSelect: () => oe(e),
      },
      {
        label: "Section",
        icon: ListViewIcon,
        divider: true,
        submenu: [
          {
            label: "Pinned",
            icon: PinIcon,
            checked: t,
            onSelect: () => !t && pe(e),
          },
          {
            label: "Projects",
            icon: Folder01Icon,
            checked: !t,
            onSelect: () => t && pe(e),
          },
        ],
      },
      {
        label: "Open project page",
        icon: FolderOpenIcon_t,
        onSelect: () => onOpenFolder(e),
      },
      {
        label: "Archive chats",
        icon: SortingAZ01Icon_r,
        divider: true,
        onSelect: () => {
          m((t) => t.filter((t) => t.folder !== e));
          F(n.length ? `${n.length} ${n.length === 1 ? "chat" : "chats"} archived` : "No chats to archive");
        },
      },
      {
        label: "Remove project",
        icon: SidebarLeftIcon_r,
        divider: true,
        onSelect: () => {
          E((t) => t.filter((t) => t.name !== e));
          m((t) =>
            t.map((t) =>
              t.folder === e
                ? {
                    ...t,
                    folder: undefined,
                  }
                : t,
            ),
          );
          F(`“${e}” removed`);
        },
      },
    ];
  };
  const _e = (e, t, n) => {
    const r = e.currentTarget;
    const i = r.querySelector(".ui-as-side__item") ?? r;
    const a = getComputedStyle(i);
    const o = getComputedStyle(r);
    const s = i.cloneNode(true);
    s.querySelector(".ui-as-chat-folder__arrow")?.remove();
    Object.assign(s.style, {
      position: "fixed",
      top: "-1000px",
      left: "0",
      width: `${i.offsetWidth}px`,
      height: `${i.offsetHeight}px`,
      display: "flex",
      alignItems: "center",
      gap: a.gap,
      padding: a.padding,
      boxSizing: "border-box",
      borderRadius: "8px",
      background: o.getPropertyValue("--card").trim() || "#ffffff",
      border: "0",
      outline: "0",
      boxShadow: "none",
      font: a.font,
      color: a.color,
      whiteSpace: "nowrap",
      overflow: "hidden",
      pointerEvents: "none",
    });
    s.querySelectorAll("svg").forEach((e) => (e.style.flex = "none"));
    document.body.appendChild(s);
    const c = r.getBoundingClientRect();
    e.dataTransfer.setDragImage(s, Math.min(e.clientX - c.left, i.offsetWidth), e.clientY - c.top);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", t);
    _(null);
    window.setTimeout(() => {
      s.remove();
      n();
    });
  };
  const ve = () => {
    S(null);
    ne(null);
    N(null);
  };
  const ye = (e, t) => {
    const n = side.current?.getBoundingClientRect();
    if (!n || !side.current) return;
    const r = t.getBoundingClientRect();
    const a = n.width / side.current.offsetWidth || 1;
    _((t) =>
      t?.id === e
        ? null
        : {
            id: e,
            left: (r.left - n.left) / a,
            below: (r.bottom - n.top) / a + 4,
            above: (r.top - n.top) / a - 4,
          },
    );
  };
  useLayoutEffect(() => {
    const e = ce.current;
    if (!g || !e || !side.current) return;
    const t = side.current.offsetHeight - 8;
    e.style.top = `${g.below + e.offsetHeight > t ? Math.max(8, g.above - e.offsetHeight) : g.below}px`;
    e.style.left = `${Math.max(8, Math.min(g.left, side.current.offsetWidth - e.offsetWidth - 8))}px`;
  }, [g, side]);
  const be = (e) => side.current?.querySelector(`[data-chat-menu="${CSS.escape(e)}"]`);
  const xe = g?.id;
  useEffect(() => {
    if (xe) {
      Ft(ce.current?.querySelector('[role="menu"]') ?? null);
    }
  }, [xe]);
  useEffect(() => {
    if (!g) return;
    const e = (e) => {
      const t = e.target;
      if (!ce.current?.contains(t) && !t.closest?.(`[data-chat-menu="${CSS.escape(g.id)}"]`)) {
        _(null);
      }
    };
    const t = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (ce.current?.contains(document.activeElement)) {
          be(g.id)?.focus({
            preventScroll: true,
          });
        }
        _(null);
      }
    };
    const n = () => _(null);
    const r = side.current?.querySelector(".ui-as-side__nav");
    document.addEventListener("pointerdown", e);
    window.addEventListener("keydown", t, true);
    r?.addEventListener("scroll", n);
    return () => {
      document.removeEventListener("pointerdown", e);
      window.removeEventListener("keydown", t, true);
      r?.removeEventListener("scroll", n);
    };
  }, [g, side]);
  const Se = (e) => [
    {
      label: "Rename",
      icon: PencilEdit02Icon,
      shortcut: "⌥⌘R",
      onSelect: () => te(e.id),
    },
    {
      label: e.pinned ? "Unpin" : "Pin",
      icon: e.pinned ? PinOffIcon : PinIcon,
      shortcut: "⌥⌘P",
      onSelect: () => le(e),
    },
    {
      label: e.unread ? "Mark as read" : "Mark as unread",
      icon: ViewIcon,
      shortcut: "⇧⌘U",
      onSelect: () =>
        I(e.id, {
          unread: !e.unread,
        }),
    },
    {
      label: "Project",
      icon: Folder01Icon,
      submenu: [
        ...T.map(({ name }) => ({
          label: name,
          icon: FolderOpenIcon_t,
          checked: e.folder === name,
          onSelect: () => {
            I(e.id, {
              folder: name,
            });
            if (!e.pinned) {
              se(name, true);
            }
          },
        })),
        {
          label: "No project",
          divider: true,
          checked: !e.folder,
          onSelect: () =>
            I(e.id, {
              folder: undefined,
            }),
        },
      ],
    },
    {
      label: "Section",
      icon: ListViewIcon,
      submenu: [
        {
          label: "Pinned",
          icon: PinIcon,
          checked: !!e.pinned,
          onSelect: () => !e.pinned && le(e),
        },
        {
          label: "Chats",
          icon: ChatsIcon,
          checked: !e.pinned,
          onSelect: () => e.pinned && le(e),
        },
      ],
    },
    {
      label: "Share",
      icon: Share08Icon,
      divider: true,
      onSelect: () => de(`${location.origin}/chat/${e.id}`, "Share link copied"),
    },
    {
      label: "Copy",
      icon: Copy01Icon,
      submenu: [
        {
          label: "Copy link",
          icon: Link01Icon,
          onSelect: () => de(`${location.origin}/chat/${e.id}`, "Link copied"),
        },
        {
          label: "Copy as Markdown",
          icon: File02Icon,
          onSelect: () => de(`# ${e.title}`, "Chat copied as Markdown"),
        },
        {
          label: "Copy chat ID",
          icon: Copy01Icon,
          onSelect: () => de(e.id, "Chat ID copied"),
        },
      ],
    },
    {
      label: "Open in new window",
      icon: SquareArrowUpRight02Icon,
      divider: true,
      onSelect: () => F("Opening in a new window"),
    },
    {
      label: "Archive",
      icon: SortingAZ01Icon_r,
      shortcut: "⇧⌘A",
      divider: true,
      onSelect: () => ue(e),
    },
  ];
  const Ce = (e) => (t) => {
    if (!t.metaKey || h) return;
    const n = t.altKey
      ? {
          KeyR: () => te(e.id),
          KeyP: () => le(e),
        }[t.code]
      : t.shiftKey
        ? {
            KeyU: () =>
              I(e.id, {
                unread: !e.unread,
              }),
            KeyA: () => ue(e),
          }[t.code]
        : undefined;
    if (n) {
      t.preventDefault();
      n();
    }
  };
  const we = T.map((e) => e.name);
  const z = (e, t = false) => (
    <div
      key={e.id}
      className="ui-as-chat-row"
      data-indent={t || undefined}
      draggable={h !== e.id}
      data-dragging={v?.id === e.id || undefined}
      data-drop={w?.id === e.id && v?.kind === "chat" && v.id !== e.id ? (w.after ? "after" : "before") : undefined}
      data-menu={g?.id === e.id || undefined}
      data-pinned={e.pinned || undefined}
      onKeyDown={Ce(e)}
      onDragStart={(t) => _e(t, e.title, () => C(e.id))}
      onDragOver={(t) => {
        if (v?.kind !== "chat") return;
        t.preventDefault();
        const n = t.currentTarget.getBoundingClientRect();
        const r = t.clientY > n.top + n.height / 2;
        if (w?.id !== e.id || w.after !== r) {
          ne({
            id: e.id,
            after: r,
          });
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (w) {
          L(w.id, w.after);
        }
        ve();
      }}
      onDragEnd={ve}
    >
      {h === e.id ? (
        <input
          className="ui-as-chat-row__rename"
          defaultValue={e.title}
          aria-label="Chat name"
          autoFocus={true}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(t) => {
            const n = t.currentTarget.value.trim();
            if (n) {
              I(e.id, {
                title: n,
              });
            }
            te(null);
          }}
          onKeyDown={(t) => {
            if (t.key === "Enter") {
              t.currentTarget.blur();
            }
            if (t.key === "Escape") {
              t.currentTarget.value = e.title;
              t.currentTarget.blur();
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="ui-as-side__item ui-as-chat-row__link"
          aria-current={active === e.title ? "page" : undefined}
          onClick={() => {
            if (e.unread) {
              I(e.id, {
                unread: false,
              });
            }
            onOpen(e);
          }}
        >
          <span className="ui-as-side__text" title={e.title} dir="auto">
            {e.title}
          </span>
          {e.unread && <span className="ui-as-chat-row__dot" aria-label="Unread" />}
        </button>
      )}
      <span className="ui-as-chat-row__tools">
        <button
          type="button"
          className="ui-as-chat-row__tool"
          aria-label={`Options for ${e.title}`}
          aria-haspopup="menu"
          aria-expanded={g?.id === e.id}
          data-chat-menu={e.id}
          onClick={(t) => ye(e.id, t.currentTarget)}
        >
          <Icon icon={MoreHorizontalIcon} size={15} />
        </button>
        <button
          type="button"
          className="ui-as-chat-row__tool ui-as-chat-row__pin"
          aria-label={e.pinned ? `Unpin ${e.title}` : `Pin ${e.title}`}
          aria-pressed={!!e.pinned}
          tabIndex={-1}
          onClick={() => le(e)}
        >
          <Icon icon={e.pinned ? PinOffIcon : PinIcon} size={14} />
        </button>
      </span>
    </div>
  );
  const B = ({ name, pinned }) => {
    const r = f.filter((t) => !t.pinned && t.folder === name);
    const i = re.has(name);
    const a = w?.id === `folder:${name}` && v?.kind === "folder" && v.id !== name;
    return (
      <Fragment key={name}>
        <div
          className="ui-as-chat-folder-row"
          draggable={ae !== name}
          data-menu={g?.id === `folder:${name}` || undefined}
          data-dragging={(v?.kind === "folder" && v.id === name) || undefined}
          data-drop={a ? (w.after ? "after" : "before") : undefined}
          onDragStart={(t) =>
            _e(t, name, () =>
              S({
                kind: "folder",
                id: name,
              }),
            )
          }
          onDragOver={(t) => {
            if (!v) return;
            if ((t.preventDefault(), v.kind === "chat")) {
              N(name);
              ne(null);
              return;
            }
            const n = t.currentTarget.getBoundingClientRect();
            const r = t.clientY > n.top + n.height / 2;
            if (w?.id !== `folder:${name}` || w.after !== r) {
              ne({
                id: `folder:${name}`,
                after: r,
              });
            }
          }}
          onDragLeave={() => N((t) => (t === name ? null : t))}
          onDrop={(t) => {
            t.preventDefault();
            if (v?.kind === "chat") {
              fe(name);
            } else {
              if (v?.kind === "folder" && w) {
                R(v.id, name, w.after);
              }
            }
            ve();
          }}
          onDragEnd={ve}
        >
          {ae === name ? (
            <input
              className="ui-as-chat-row__rename ui-as-chat-folder__rename"
              defaultValue={name}
              aria-label="Project name"
              autoFocus={true}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(t) => me(name, t.currentTarget.value)}
              onKeyDown={(t) => {
                if (t.key === "Enter") {
                  t.currentTarget.blur();
                }
                if (t.key === "Escape") {
                  t.currentTarget.value = name;
                  t.currentTarget.blur();
                }
              }}
            />
          ) : (
            <button
              type="button"
              className="ui-as-side__item ui-as-chat-folder"
              aria-expanded={i}
              title={rail ? name : undefined}
              data-drop={j === name || undefined}
              onClick={() => se(name)}
            >
              <Icon icon={i ? FolderOpenIcon_t : Folder01Icon} size={16} />
              <span className="ui-as-side__text" title={name}>
                {name}
              </span>
              <span className="ui-as-chat-folder__arrow" aria-hidden="true">
                <Icon icon={ArrowRight01Icon} size={13} />
              </span>
            </button>
          )}
          <span className="ui-as-chat-row__tools">
            <button
              type="button"
              className="ui-as-chat-row__tool"
              aria-label={`Options for ${name}`}
              aria-haspopup="menu"
              aria-expanded={g?.id === `folder:${name}`}
              data-chat-menu={`folder:${name}`}
              onClick={(t) => ye(`folder:${name}`, t.currentTarget)}
            >
              <Icon icon={MoreHorizontalIcon} size={15} />
            </button>
            <button
              type="button"
              className="ui-as-chat-row__tool ui-as-chat-row__pin"
              aria-label={pinned ? `Unpin ${name}` : `Pin ${name}`}
              aria-pressed={pinned}
              tabIndex={-1}
              onClick={() => pe(name)}
            >
              <Icon icon={pinned ? PinOffIcon : PinIcon} size={14} />
            </button>
          </span>
        </div>
        {i && (
          <div className="ui-as-chat-folder__chats">
            {r.length === 0 ? (
              <span className="ui-as-side__empty ui-as-chat-folder__empty">No chats yet</span>
            ) : (
              r.map((e) => z(e, true))
            )}
          </div>
        )}
      </Fragment>
    );
  };
  const Te = f.filter((e) => e.pinned);
  const Ee = T.filter((e) => e.pinned);
  const De = T.filter((e) => !e.pinned);
  const V = f.filter((e) => !e.pinned && !(e.folder && we.includes(e.folder)));
  const Oe = g && f.find((e) => e.id === g.id);
  const H = g?.id.startsWith("folder:") ? T.find((e) => `folder:${e.name}` === g.id) : undefined;
  return (
    <>
      {(Ee.length > 0 || Te.length > 0) && (
        <div className="ui-as-side__group ui-as-chat-pinned" role="group" aria-label="Pinned">
          <span className="ui-as-side__label">Pinned</span>
          {Ee.map(B)}
          {Te.map((e) => z(e))}
        </div>
      )}
      <div className="ui-as-side__group ui-as-chat-folders" role="group" aria-label="Projects">
        <span className="ui-as-side__label">Projects</span>
        {De.length === 0 && <span className="ui-as-side__empty">No projects yet</span>}
        {De.map(B)}
      </div>
      {loose && (
        <div className="ui-as-side__group ui-as-chats" role="group" aria-label="Chats">
          <span className="ui-as-side__label">Chats</span>
          {V.length === 0 && <span className="ui-as-side__empty">No chats yet</span>}
          {V.map((e) => z(e))}
        </div>
      )}
      {g &&
        (Oe || H) &&
        side.current &&
        createPortal(
          <div
            ref={ce}
            className="ui-as-menu ui-as-chat-menu"
            style={{
              left: g.left,
            }}
            role="dialog"
            aria-label={`Options for ${Oe ? Oe.title : H?.name}`}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                be(g.id)?.focus({
                  preventScroll: true,
                });
                _(null);
              }
            }}
          >
            <MenuList
              items={Oe ? Se(Oe) : H ? he(H.name, H.pinned) : []}
              onPick={() => {
                const e = be(g.id);
                _(null);
                zt(e);
              }}
            />
          </div>,
          side.current,
        )}
      {P && app.current && createPortal(P, app.current)}
    </>
  );
}
const Zt = {
  DOC: "blue",
  PDF: "rose",
  XLS: "emerald",
};
const fileKinds = {
  DOC: "Document",
  PDF: "PDF",
  XLS: "Spreadsheet",
};
function TemplateCard({ file, meta, onOpen }) {
  return (
    <button type="button" className="ui-as-template" title={file.name} onClick={onOpen && (() => onOpen(file))}>
      <span className="ui-as-template__preview">
        <Doc type={file.type} color={Zt[file.type]} />
      </span>
      <b className="ui-as-template__name">{file.name}</b>
      <span className="ui-as-meta">{meta}</span>
    </button>
  );
}
const en = {
  DOC: [[100], [31, 31, 31], [48, 48], [31, 31, 31], [24, 48, 24], [31, 31]],
  PDF: [[100], [48, 48], [31, 62]],
  XLS: [
    [31, 31, 31],
    [31, 31, 31],
    [31, 31, 31],
    [31, 31, 31],
    [31, 31, 31],
  ],
};
function Doc({ type, color }) {
  return (
    <span className="ui-as-doc" data-color={color} aria-hidden="true">
      <span className="ui-as-doc__art">
        <span className="ui-as-doc__page" data-type={type}>
          {type === "PDF" && <span className="ui-as-doc__image" />}
          <span className="ui-as-doc__rows">
            {en[type].map((e, t) => (
              <span key={t} className="ui-as-doc__row">
                {e.map((e, t) => (
                  <i
                    key={t}
                    style={{
                      width: `${e}%`,
                    }}
                  />
                ))}
              </span>
            ))}
          </span>
        </span>
        <span className="ui-as-doc__type">{type}</span>
      </span>
    </span>
  );
}
const nn = (e) => (e.artifact === undefined ? e.id : (e.id ?? e.artifact));
const rn = (e) => !!e && typeof e == "object" && "state" in e && "open" in e;
function useWorkArea(e = {}) {
  const {
    tabs: t = [],
    defaultTabs: n,
    initialTabs: r,
    artifacts: i = {},
    onOpenArtifact: a,
    onArtifactChange: o,
    newTab: s = {},
    loading: c = false,
  } = e;
  const l = useId().replace(/:/g, "");
  const u = useRef(0);
  const d = (e = false) =>
    ((e ? r : undefined) ?? n ?? (t.length ? t.map(nn) : ["new"])).flatMap((e) => {
      if (e === "new")
        return s === false
          ? []
          : [
              {
                key: `n:${++u.current}`,
              },
            ];
      const n = t.find((t) => nn(t) === e);
      return n
        ? n.artifact === undefined
          ? [
              {
                key: `p:${n.id}`,
                page: n.id,
              },
            ]
          : [
              {
                key: `a:${n.artifact}`,
                artifact: n.artifact,
                from: n.from,
              },
            ]
        : [];
    });
  const [f, p] = useState(() => {
    // Restart the New-tab counter: React's StrictMode runs this initializer twice in development
    u.current = 0;
    const e = d(true);
    return {
      tabs: e,
      active: e[0]?.key ?? null,
    };
  });
  const [m, h] = useState(0);
  const [ee, te] = useState({});
  const [g, _] = useState({});
  const [v, y] = useState({});
  const b = (e) => ee[e] ?? v[e] ?? i[e];
  const x = (e, t) => {
    a?.(e, t);
    const n = `a:${e}`;
    p((r) => {
      const i = r.tabs.length ? r.tabs : d();
      return {
        tabs: i.some((e) => e.key === n)
          ? i
          : [
              ...i,
              {
                key: n,
                artifact: e,
                from: t,
              },
            ],
        active: n,
      };
    });
    h((e) => e + 1);
  };
  const S = (e) => {
    const t = `p:${e}`;
    p((n) => ({
      tabs: n.tabs.some((e) => e.key === t)
        ? n.tabs
        : [
            ...n.tabs,
            {
              key: t,
              page: e,
            },
          ],
      active: t,
    }));
    h((e) => e + 1);
  };
  const C = () => {
    const e = `n:${++u.current}`;
    p((t) => ({
      tabs: [
        ...t.tabs,
        {
          key: e,
        },
      ],
      active: e,
    }));
    h((e) => e + 1);
    return e;
  };
  return {
    open: x,
    show: S,
    openNew: () => void C(),
    artifact: b,
    state: {
      uid: l,
      loading: c,
      tabs: f.tabs,
      active: f.tabs.some((e) => e.key === f.active) ? f.active : (f.tabs[0]?.key ?? null),
      reveal: m,
      page: (e) => t.find((t) => t.artifact === undefined && t.id === e),
      newTab: s,
      select: (e) =>
        p((t) => ({
          ...t,
          active: e,
        })),
      close: (e) =>
        p((t) => {
          const n = t.tabs.findIndex((t) => t.key === e);
          if (n < 0) return t;
          const r = t.tabs.filter((t) => t.key !== e);
          return {
            tabs: r,
            active: t.active === e ? (r[Math.min(n, r.length - 1)]?.key ?? null) : t.active,
          };
        }),
      reset: () =>
        p(() => {
          const e = d();
          return {
            tabs: e,
            active: e[0]?.key ?? null,
          };
        }),
      openNew: C,
      openIn: (e, t, n) => {
        a?.(t, n);
        const r = `a:${t}`;
        p((i) =>
          i.tabs.some((e) => e.key === r)
            ? {
                tabs: i.tabs.filter((t) => t.key !== e),
                active: r,
              }
            : {
                tabs: i.tabs.map((i) =>
                  i.key === e
                    ? {
                        key: r,
                        artifact: t,
                        from: n,
                      }
                    : i,
                ),
                active: r,
              },
        );
      },
      edited: (e) => e in ee,
      memo: (e) => g[e],
      setMemo: (e, t) =>
        _((n) => ({
          ...n,
          [e]: t,
        })),
      change: (e, t) => {
        te((n) => ({
          ...n,
          [e]: t,
        }));
        o?.(e, t);
      },
      seed: (e, t) =>
        y((n) =>
          n[e] || ee[e] || i[e]
            ? n
            : {
                ...n,
                [e]: t,
              },
        ),
    },
  };
}
const Compon = createContext(null);
const useShellWorkArea = () => useContext(Compon);
const cn = (e, t) => {
  if (t.artifact !== undefined)
    return e.loading
      ? {
          title: "Loading",
          label: <Skeleton width={72} height={8} />,
          glyph: <Skeleton width={14} height={14} radius={4} />,
        }
      : {
          title: t.artifact,
          glyph: <Icon icon={yn(t.artifact)} size={14} />,
        };
  if (t.page !== undefined) {
    const n = e.page(t.page);
    return {
      title: n?.title ?? t.page,
      label: n?.label,
      glyph: <Icon icon={n?.icon ?? DashboardSquare02Icon} size={14} />,
      count: n?.count,
    };
  }
  return {
    title: "New tab",
    glyph: <Icon icon={Globe02Icon} size={14} />,
  };
};
function Bar({ ws, label }) {
  const n = ws.state;
  const r = useRef(null);
  const i = n.tabs.map((e) => e.key);
  const a = n.active ?? "";
  const o = (e) =>
    window.setTimeout(() =>
      r.current?.querySelector(`[data-tab="${CSS.escape(e)}"]`)?.focus({
        preventScroll: true,
      }),
    );
  const s = (e, t) => {
    const r = i.indexOf(e);
    const s = i.filter((t) => t !== e);
    const c = e === a ? s[Math.min(r, s.length - 1)] : a;
    n.close(e);
    if (t && c) {
      o(c);
    }
  };
  useEffect(() => {
    const e = r.current;
    const t = e?.querySelector(`[data-tab="${CSS.escape(a)}"]`);
    if (!e || !t) return;
    const n = (t.closest(".ui-asw-ptab-wrap") ?? t).getBoundingClientRect();
    const i = e.getBoundingClientRect();
    if (n.left < i.left) {
      e.scrollLeft -= i.left - n.left + 8;
    } else {
      if (n.right > i.right - 16) {
        e.scrollLeft += n.right - i.right + 24;
      }
    }
  }, [a, i.length]);
  const [c, l] = useState(false);
  useLayoutEffect(() => {
    const e = r.current;
    if (!e) return;
    const t = () => l(e.scrollWidth - e.clientWidth - e.scrollLeft > 1);
    t();
    const n = new ResizeObserver(t);
    n.observe(e);
    e.addEventListener("scroll", t, {
      passive: true,
    });
    return () => {
      n.disconnect();
      e.removeEventListener("scroll", t);
    };
  }, [i.length]);
  return (
    <div className="ui-asw-bar">
      <div
        ref={r}
        className="ui-asw-ptabs"
        role="tablist"
        aria-label={label}
        data-more={c || undefined}
        onKeyDown={(e) => {
          const t = document.activeElement?.dataset.tab ?? a;
          if (e.key === "Delete" || e.key === "Backspace") {
            e.preventDefault();
            return s(t, true);
          }
          rovingKey(e, i, t, (e) => {
            n.select(e);
            o(e);
          });
        }}
      >
        {n.tabs.map((e, t) => {
          const r = cn(n, e);
          const i = e.key === a;
          return (
            <span key={e.key} className="ui-asw-ptab-wrap" data-on={i || undefined}>
              <button
                type="button"
                role="tab"
                id={`${n.uid}-tab-${t}`}
                aria-controls={i ? `${n.uid}-pane-${t}` : undefined}
                className="ui-asw-ptab"
                data-tab={e.key}
                aria-selected={i}
                aria-keyshortcuts="Delete"
                tabIndex={i ? 0 : -1}
                title={r.title}
                onClick={() => n.select(e.key)}
              >
                {r.glyph}
                <span className="ui-asw-ptab__name" dir="auto">
                  {r.label ?? r.title}
                </span>
                {!!r.count && <span className="ui-asw-ptab__count">{St(r.count)}</span>}
              </button>
              <button
                type="button"
                className="ui-asw-ptab__close"
                tabIndex={-1}
                aria-label={`Close ${r.title}`}
                onClick={() => s(e.key, false)}
              >
                <Icon icon={SidebarLeftIcon_r} size={10} stroke={2.2} />
              </button>
            </span>
          );
        })}
      </div>
      {n.newTab !== false && (
        <button
          type="button"
          className="ui-asw-ptab-new"
          aria-label="New tab"
          title="New tab"
          onClick={(e) => {
            const t = n.openNew();
            if (e.detail === 0) {
              o(t);
            }
          }}
        >
          <Icon icon={PlusSignIcon} size={14} />
        </button>
      )}
    </div>
  );
}
function ArtSkel() {
  return (
    <Loading label="Loading the file" className="ui-as-art-skel">
      <div className="ui-as-art-skel__head" data-skel="">
        <Skeleton width={24} height={24} radius={6} />
        <span className="ui-as-art-skel__name">
          <Skeleton width={132} height={10} />
          <Skeleton width={56} height={8} />
        </span>
      </div>
      <div className="ui-as-art-skel__body" data-skel="">
        {[100, 92, 96, 64, 0, 100, 88, 72].map((e, t) =>
          e ? <Skeleton key={t} width={`${e}%`} height={10} /> : <span key={t} className="ui-as-art-skel__gap" />,
        )}
      </div>
    </Loading>
  );
}
function Pane({ ws }) {
  const t = ws.state;
  const n = t.newTab || {};
  return (
    <>
      {t.tabs.map((r, i) => {
        const a = r.key === t.active;
        return r.page === undefined && !a ? null : (
          <div
            key={r.key}
            className="ui-asw-pane"
            role="tabpanel"
            id={`${t.uid}-pane-${i}`}
            aria-labelledby={`${t.uid}-tab-${i}`}
            hidden={!a}
          >
            {r.page === undefined ? (
              r.artifact !== undefined && t.loading ? (
                <ArtSkel />
              ) : r.artifact === undefined ? (
                <WorkspacePanel
                  tools={n.tools}
                  sources={n.sources}
                  onOpen={(e) => {
                    const i = (n.sources ?? zr).find((t) => t.id === e);
                    if (i?.artifact) {
                      t.openIn(r.key, i.artifact, i.source);
                    }
                    n.onOpen?.(e);
                  }}
                />
              ) : (
                <Art
                  key={r.artifact}
                  file={{
                    name: r.artifact,
                    from: r.from,
                  }}
                  artifact={ws.artifact(r.artifact)}
                  edited={t.edited(r.artifact)}
                  lookup={ws.artifact}
                  memo={t.memo(r.artifact)}
                  onMemo={(e) => t.setMemo(r.artifact, e)}
                  onChange={(e) => t.change(r.artifact, e)}
                  onSeed={t.seed}
                  onOpen={(t) => ws.open(t, r.from)}
                />
              )
            ) : (
              t.page(r.page)?.content
            )}
          </div>
        );
      })}
    </>
  );
}
function Art({ file, artifact, edited, lookup, memo, onMemo, onChange, onOpen, onSeed }) {
  const l = artifact ?? {};
  const u = useRef(null);
  const d = useSn(u);
  const f = [file.from, l.updated].filter(Boolean);
  return (
    <div ref={u} className="ui-asw-art">
      <header className="ui-asw-art__head">
        <span className="ui-asw-art__glyph" aria-hidden="true">
          {fileGlyph(file.name)}
        </span>
        <span className="ui-asw-art__title">
          <b dir="auto" title={file.name}>
            {file.name}
          </b>
          {f.length > 0 && (
            <span>
              {f.map((e, t) => (
                <Fragment key={t}>
                  {t > 0 && <i aria-hidden="true">{" · "}</i>}
                  {e}
                </Fragment>
              ))}
            </span>
          )}
        </span>
      </header>
      {l.preview ??
        (l.doc ? (
          <Dc
            name={file.name}
            doc={l.doc}
            edited={edited}
            width={d}
            onChange={(e) =>
              onChange({
                ...l,
                doc: {
                  ...l.doc,
                  html: e,
                },
              })
            }
          />
        ) : l.table ? (
          <Sh
            name={file.name}
            table={l.table}
            meta={l.sheet}
            width={d}
            memo={memo}
            onMemo={onMemo}
            onChange={(e, t) =>
              onChange({
                ...l,
                table: e,
                sheet: t,
              })
            }
          />
        ) : l.code ? (
          <ArtCode kind="code" code={l.code} name={file.name} />
        ) : l.image ? (
          <ArtCode kind="image" image={l.image} name={file.name} />
        ) : l.files ? (
          <FdSort
            name={file.name}
            entries={l.files}
            lookup={lookup}
            width={d}
            memo={memo}
            onMemo={onMemo}
            onOpen={onOpen}
            onSeed={onSeed}
            onChange={(e) =>
              onChange({
                ...l,
                files: e,
                updated: e.length === 1 ? "1 item" : `${e.length} items`,
              })
            }
          />
        ) : (
          <p className="ui-asw-art__none">No preview for this file yet.</p>
        ))}
    </div>
  );
}
function ArtifactChips({ names, onOpen }) {
  return (
    <div className="ui-asw-files">
      {names.map((e) => (
        <button key={e} type="button" className="ui-asw-file" title={e} onClick={() => onOpen(e)}>
          {fileGlyph(e)}
          <span className="ui-asw-file__name">{hn(e)}</span>
        </button>
      ))}
    </div>
  );
}
const mn = new Intl.NumberFormat("en");
const hn = (e, t = 30) => {
  if (e.length <= t) return e;
  const n = Math.min(12, Math.floor(t / 2.5));
  return `${e.slice(0, t - n - 1).trimEnd()}…${e.slice(-n)}`;
};
const Glyph = ({ type = "doc" }) => (
  <svg
    className="ui-asw-glyph"
    data-type={type}
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z"
      fill="currentColor"
      opacity="0.45"
    />
    <path d="M7.2 1v1.8c0 .55.45 1 1 1H10Z" fill="currentColor" />
    <path d="M4 6.6h4M4 8.6h2.6" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);
const Glyph2 = () => (
  <svg
    className="ui-asw-glyph"
    data-type="sheet"
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z"
      fill="currentColor"
      opacity="0.45"
    />
    <path d="M7.2 1v1.8c0 .55.45 1 1 1H10Z" fill="currentColor" />
    <rect x="3.4" y="5.6" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
    <rect x="6.3" y="5.6" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
    <rect x="3.4" y="7.8" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
    <rect x="6.3" y="7.8" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
  </svg>
);
const Glyph3 = () => (
  <svg
    className="ui-asw-glyph"
    data-type="folder"
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z"
      fill="currentColor"
    />
    <path
      d="M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z"
      fill="currentColor"
      opacity="0.45"
    />
  </svg>
);
const yn = (e) => {
  const t = e.includes(".") ? e.slice(e.lastIndexOf(".") + 1).toLowerCase() : "";
  return t
    ? ["csv", "xls", "xlsx", "ods", "tsv"].includes(t)
      ? Table01Icon
      : ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"].includes(t)
        ? Image01Icon
        : ["json", "yaml", "yml", "js", "ts", "tsx", "jsx", "py", "sh", "toml", "sql", "css", "html"].includes(t)
          ? FileCodeIcon
          : File01Icon
    : Folder01Icon;
};
const fileGlyph = (e) => {
  const t = e.includes(".") ? e.slice(e.lastIndexOf(".") + 1).toLowerCase() : "";
  return t ? (
    ["csv", "xls", "xlsx", "ods", "tsv"].includes(t) ? (
      <Glyph2 />
    ) : ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"].includes(t) ? (
      <Glyph type="image" />
    ) : ["json", "yaml", "yml", "js", "ts", "tsx", "jsx", "py", "sh", "toml", "sql", "css", "html"].includes(t) ? (
      <Glyph type="code" />
    ) : (
      <Glyph />
    )
  ) : (
    <Glyph3 />
  );
};
function Wireframe({ blocks }) {
  return (
    <svg className="ui-asw-wire" viewBox="0 0 120 80" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      <rect className="ui-asw-wire__frame" x="0.5" y="0.5" width="119" height="79" rx="6" />
      {blocks.map((e, t) => (
        <rect
          key={t}
          className="ui-asw-wire__block"
          data-tone={e.tone ?? "soft"}
          x={e.x}
          y={e.y}
          width={e.w}
          height={e.h}
          rx={e.r ?? 2}
        />
      ))}
    </svg>
  );
}
function useSn(e) {
  const [t, n] = useState(0);
  useLayoutEffect(() => {
    const t = e.current;
    if (!t) return;
    const r = () => n(t.clientWidth);
    r();
    const i = new ResizeObserver(r);
    i.observe(t);
    return () => i.disconnect();
  }, [e]);
  return t;
}
const Cn = (e) => {
  for (let t = e?.parentElement; t; t = t.parentElement)
    if (/(auto|scroll)/.test(getComputedStyle(t).overflowY)) return t;
  return null;
};
const wn = (e) => {
  const t = Cn(e);
  if (!e || !t) return;
  const n = t.getBoundingClientRect();
  const r = e.getBoundingClientRect();
  if (r.top < n.top + 4) {
    t.scrollTop -= n.top + 4 - r.top;
  } else {
    if (r.bottom > n.bottom - 4) {
      t.scrollTop += r.bottom - n.bottom + 4;
    }
  }
};
const Tn = typeof navigator < "u" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const Q = Tn ? "⌘" : "Ctrl+";
const En = Tn ? "⇧" : "Shift+";
const Dn = (e) => e.preventDefault();
const On = (e) =>
  [...e.querySelectorAll("[data-tool]")].filter((e) => !e.closest(".ui-as-popover") && e.getClientRects().length > 0);
function Tip({ label, className, children }) {
  const r = useRef(null);
  const i = useRef(0);
  const a = useRef(null);
  const o = useRef(0);
  const [s, c] = useState(null);
  const l = () => {
    const e = r.current;
    if (!e) return;
    const t = On(e);
    i.current = Z(i.current, 0, Math.max(0, t.length - 1));
    e.querySelectorAll("[data-tool]").forEach((e) => (e.tabIndex = -1));
    if (t[i.current]) {
      t[i.current].tabIndex = 0;
    }
  };
  useLayoutEffect(l);
  useEffect(() => () => window.clearTimeout(o.current), []);
  useLayoutEffect(() => {
    const e = a.current;
    const t = r.current;
    if (e && t && s) {
      e.style.left = `${Z(s.x - e.offsetWidth / 2, 4, t.clientWidth - e.offsetWidth - 4)}px`;
    }
  }, [s]);
  const u = (e) => {
    const t = r.current;
    if (!t || !e.dataset.tip || e.getAttribute("aria-expanded") === "true") return c(null);
    const n = e.getBoundingClientRect();
    const i = t.getBoundingClientRect();
    c({
      text: e.dataset.tip,
      keys: e.dataset.keys,
      x: n.left - i.left + n.width / 2,
      y: n.bottom - i.top + 6,
    });
  };
  const d = () => {
    window.clearTimeout(o.current);
    c(null);
  };
  return (
    <div
      ref={r}
      role="toolbar"
      aria-label={label}
      className={["ui-asw-tb", className].filter(Boolean).join(" ")}
      onKeyDown={(e) => {
        const t = e.target;
        if (t.closest(".ui-as-popover")) return;
        if (e.key === "Escape") return d();
        const n = On(r.current);
        const a = n.indexOf(t);
        const o = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        const s = o ? (a + o + n.length) % n.length : e.key === "Home" ? 0 : e.key === "End" ? n.length - 1 : -1;
        if (!(a < 0 || s < 0)) {
          e.preventDefault();
          i.current = s;
          l();
          n[s].focus();
        }
      }}
      onFocus={(e) => {
        const t = e.target;
        const n = On(r.current).indexOf(t);
        if (n >= 0) {
          i.current = n;
          l();
        }
        if (n >= 0 && t.matches(":focus-visible")) {
          u(t);
        } else {
          d();
        }
      }}
      onBlur={d}
      onPointerOver={(e) => {
        const t = e.target.closest("[data-tip]");
        if (t && !t.closest(".ui-as-popover")) {
          window.clearTimeout(o.current);
          o.current = window.setTimeout(() => u(t), s ? 0 : 480);
        }
      }}
      onPointerLeave={d}
      onPointerDown={d}
    >
      {children}
      {s && (
        <span
          ref={a}
          className="ui-asw-tip"
          aria-hidden="true"
          style={{
            top: s.y,
          }}
        >
          {s.text}
          {s.keys && <kbd>{s.keys}</kbd>}
        </span>
      )}
    </div>
  );
}
function Tool({ icon, label, keys, pressed, disabled, onClick }) {
  return (
    <button
      type="button"
      className="ui-asw-tool"
      data-tool={true}
      data-tip={label}
      data-keys={keys}
      aria-label={label}
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      onMouseDown={Dn}
      onClick={() => !disabled && onClick()}
    >
      <Icon icon={icon} size={16} />
    </button>
  );
}
function ToolAnchor({ icon, label, text, items, align = "start" }) {
  return (
    <ShellMenu
      align={align}
      items={items}
      className="ui-asw-tool-anchor"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          className="ui-asw-tool ui-asw-tool--menu"
          data-tool={true}
          data-tip={label}
          aria-label={text ? `${label}: ${text}` : label}
          aria-haspopup="menu"
          aria-expanded={open}
          onMouseDown={Dn}
          onClick={toggle}
        >
          <Icon icon={icon} size={16} />
          {text && <span className="ui-asw-tool__text">{text}</span>}
          <Icon icon={ArrowDown01Icon} size={12} />
        </button>
      )}
    />
  );
}
const jn = (e) => e.key === "ContextMenu" || (e.shiftKey && e.key === "F10");
function useMn() {
  const [e, t] = useState(null);
  const n = (e, n, r, i) =>
    t({
      x: e,
      y: n,
      kind: r,
      back: i ?? document.activeElement,
    });
  return {
    open: n,
    openOn: (e, t, r) => {
      const i = e?.getBoundingClientRect();
      if (i) {
        n(i.left + Math.min(12, i.width / 2), i.top + Math.min(i.height, 26), t, r);
      }
    },
    render: (n) => {
      if (!e) return null;
      const { label: r, items: i } = n(e.kind);
      return (
        <Menu
          key={`${e.x}:${e.y}:${e.kind}`}
          x={e.x}
          y={e.y}
          label={r}
          items={i}
          back={e.back}
          onClose={(n) => {
            t(null);
            if (n && e.back?.isConnected) {
              e.back.focus({
                preventScroll: true,
              });
            }
          }}
        />
      );
    },
    isOpen: !!e,
  };
}
function Menu({ x, y, label, items, back, onClose }) {
  const o = useRef(null);
  const s = useRef(onClose);
  s.current = onClose;
  const c = back?.closest(".ui-as") ?? document.body;
  useLayoutEffect(() => {
    const n = o.current;
    if (!n) return;
    n.style.left = `${x}px`;
    n.style.top = `${y}px`;
    const r = n.getBoundingClientRect();
    const i = r.left - x;
    const a = r.top - y;
    const s = x + r.width > window.innerWidth - 6 ? Math.max(6, x - r.width) : x;
    const c = y + r.height > window.innerHeight - 6 ? Math.max(6, y - r.height) : y;
    n.style.left = `${s - i}px`;
    n.style.top = `${c - a}px`;
  }, [x, y]);
  useEffect(() => {
    const e = (e) => !!e && !!o.current?.contains(e);
    const t = (t) => !e(t.target) && s.current(false);
    const n = (t) => !e(t.target) && s.current(false);
    const r = () => s.current(false);
    document.addEventListener("pointerdown", t, true);
    window.addEventListener("scroll", n, true);
    window.addEventListener("resize", r);
    window.addEventListener("blur", r);
    return () => {
      document.removeEventListener("pointerdown", t, true);
      window.removeEventListener("scroll", n, true);
      window.removeEventListener("resize", r);
      window.removeEventListener("blur", r);
    };
  }, []);
  return createPortal(
    <div
      ref={o}
      className="ui-as-menu ui-asw-ctx"
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <MenuList2 items={items} label={label} close={(e) => s.current(e)} focusFirst={true} />
    </div>,
    c,
  );
}
function MenuList2({ items, label, close, onBack, focusFirst }) {
  const a = useRef(null);
  const [o, s] = useState(null);
  const c = useRef(0);
  const u = () => [...(a.current?.querySelectorAll(":scope > .ui-asw-ctx__row > [role^='menuitem']") ?? [])];
  useLayoutEffect(() => {
    const e = a.current?.parentElement;
    if (e?.classList.contains("ui-asw-ctx__sub")) {
      const t = e.getBoundingClientRect();
      if (t.right > window.innerWidth - 6) {
        e.dataset.flip = "";
      }
      if (t.bottom > window.innerHeight - 6) {
        e.style.top = `${window.innerHeight - 6 - t.bottom - 4}px`;
      }
    }
    if (focusFirst) {
      (u().find((e) => !e.hasAttribute("aria-disabled")) ?? u()[0])?.focus({
        preventScroll: true,
      });
    }
    return () => window.clearTimeout(c.current);
  }, []);
  const d = (t, r) => {
    const i = items[t];
    if (i && !i.disabled) {
      if (i.submenu)
        return s({
          at: t,
          key: r,
        });
      close(true);
      i.onSelect?.();
    }
  };
  return (
    <div
      ref={a}
      role="menu"
      aria-label={label}
      className="ui-as-menu__list"
      onKeyDown={(t) => {
        t.stopPropagation();
        const i = u();
        const a = i.indexOf(document.activeElement);
        const o = (e) => {
          t.preventDefault();
          s(null);
          i[(e + i.length) % i.length]?.focus({
            preventScroll: true,
          });
        };
        if (t.key === "ArrowDown") {
          o(a + 1);
        } else {
          if (t.key === "ArrowUp") {
            o(a < 0 ? -1 : a - 1);
          } else {
            if (t.key === "Home") {
              o(0);
            } else {
              if (t.key === "End") {
                o(-1);
              } else {
                if ((t.key === "ArrowRight" && items[a]?.submenu) || ((t.key === "Enter" || t.key === " ") && a >= 0)) {
                  t.preventDefault();
                  d(a, true);
                } else {
                  if (t.key === "ArrowLeft" && onBack) {
                    t.preventDefault();
                    onBack();
                  } else {
                    if (t.key === "Escape") {
                      t.preventDefault();
                      if (onBack) {
                        onBack();
                      } else {
                        close(true);
                      }
                    } else {
                      if (t.key === "Tab") {
                        t.preventDefault();
                        close(true);
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }}
    >
      {items.map((e, t) => (
        <Fragment key={`${t}-${e.label}`}>
          {e.divider && t > 0 && <span className="ui-as-menu__sep" role="separator" />}
          <span className="ui-asw-ctx__row">
            <button
              type="button"
              role={e.checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={e.checked}
              aria-disabled={e.disabled || undefined}
              aria-haspopup={e.submenu ? "menu" : undefined}
              aria-expanded={e.submenu ? o?.at === t : undefined}
              tabIndex={-1}
              className="ui-as-menu__item"
              data-danger={e.danger || undefined}
              data-open={(e.submenu && o?.at === t) || undefined}
              onPointerEnter={(n) => {
                if (n.pointerType === "mouse") {
                  n.currentTarget.focus({
                    preventScroll: true,
                  });
                }
                window.clearTimeout(c.current);
                c.current = window.setTimeout(
                  () =>
                    s(
                      e.submenu && !e.disabled
                        ? {
                            at: t,
                            key: false,
                          }
                        : null,
                    ),
                  e.submenu ? 90 : 180,
                );
              }}
              onClick={() => d(t, false)}
            >
              <Icon icon={e.icon} size={15} />
              <span className="ui-as-menu__label">
                <span className="ui-as-menu__text">{e.label}</span>
              </span>
              {e.keys && <kbd className="ui-as-menu__kbd">{e.keys}</kbd>}
              {e.checked && <Icon icon={Tick02Icon} size={14} />}
              {e.submenu && <Icon icon={ArrowRight01Icon} size={14} />}
            </button>
            {e.submenu && o?.at === t && (
              <span className="ui-as-menu ui-asw-ctx__sub">
                <MenuList2
                  items={e.submenu}
                  label={e.label}
                  close={close}
                  focusFirst={o.key}
                  onBack={() => {
                    s(null);
                    u()[t]?.focus({
                      preventScroll: true,
                    });
                  }}
                />
              </span>
            )}
          </span>
        </Fragment>
      ))}
    </div>
  );
}
const Fn = (e) => {
  try {
    navigator.clipboard?.writeText(e).catch(() => {});
  } catch {}
};
const In = async () => {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
};
function ArtCode({ kind, code, image, name }) {
  const i = useRef(null);
  const a = useMn();
  const [o, s] = useState("");
  const c = () => {
    const e = i.current;
    const t = window.getSelection();
    if (!e || !t) return;
    const n = document.createRange();
    n.selectNodeContents(e);
    t.removeAllRanges();
    t.addRange(n);
  };
  const l = () => {
    const n = window.getSelection();
    const r = n && !n.isCollapsed && i.current?.contains(n.anchorNode) ? n.toString() : "";
    Fn(kind === "code" ? r || code || "" : (i.current?.querySelector("svg")?.outerHTML ?? ""));
    s("");
    window.setTimeout(
      () => s(r ? "Copied the selection" : kind === "code" ? "Copied the code" : "Copied the image"),
      30,
    );
  };
  const u = (e) => {
    e.preventDefault();
    a.open(e.clientX, e.clientY, "still", i.current);
  };
  const d = (e) => {
    if (jn(e)) {
      e.preventDefault();
      a.openOn(i.current, "still", i.current);
    }
  };
  return (
    <>
      {kind === "code" ? (
        <pre
          ref={i}
          className="ui-asw-art__code"
          tabIndex={0}
          aria-label={`${name}, code`}
          onContextMenu={u}
          onKeyDown={d}
        >
          {code}
        </pre>
      ) : (
        <div
          ref={i}
          className="ui-asw-art__image"
          tabIndex={0}
          role="img"
          aria-label={`${name}, image`}
          onContextMenu={u}
          onKeyDown={d}
        >
          <Wireframe blocks={image ?? []} />
        </div>
      )}
      {a.render(() => ({
        label: name,
        items: [
          {
            label: kind === "code" ? "Copy" : "Copy image",
            icon: Copy01Icon,
            keys: `${Q}C`,
            onSelect: l,
          },
          ...(kind === "code"
            ? [
                {
                  label: "Select all",
                  icon: CursorTextIcon,
                  keys: `${Q}A`,
                  onSelect: c,
                },
              ]
            : []),
        ],
      }))}
      <span className="ui-asw-sr" role="status" aria-live="polite">
        {o}
      </span>
    </>
  );
}
const Rn = [
  {
    id: "p",
    label: "Text",
    icon: TextIcon,
  },
  {
    id: "h1",
    label: "Heading 1",
    icon: Heading01Icon,
  },
  {
    id: "h2",
    label: "Heading 2",
    icon: Heading02Icon,
  },
  {
    id: "h3",
    label: "Heading 3",
    icon: Heading03Icon,
  },
  {
    id: "blockquote",
    label: "Quote",
    icon: QuoteDownIcon,
  },
];
const zn = {
  block: "p",
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  code: false,
  link: false,
  ul: false,
  ol: false,
  check: false,
};
const Bn = (e) =>
  e.replace(
    /[&<>"]/g,
    (e) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
      })[e],
  );
const Vn = (e) => {
  if (e.html !== undefined) return e.html;
  const t = e.bullets ?? [];
  const n = t.length > 0 && t.every((e) => /^\[( |x)\] /i.test(e));
  const r = t.length
    ? n
      ? `<ul data-check>${t.map((e) => `<li${/^\[x\]/i.test(e) ? " data-done" : ""}>${Bn(e.slice(4))}</li>`).join("")}</ul>`
      : `<ul>${t.map((e) => `<li>${Bn(e)}</li>`).join("")}</ul>`
    : "";
  return [`<h1>${Bn(e.title)}</h1>`, ...(e.paragraphs ?? []).map((e) => `<p>${Bn(e)}</p>`), r].join("");
};
const Hn = {
  "#": "h1",
  "##": "h2",
  "###": "h3",
  ">": "blockquote",
  "-": "ul",
  "*": "ul",
  "1.": "ol",
  "[ ]": "check",
  "[]": "check",
};
function Dc({ name, doc, edited, width, onChange }) {
  const o = useRef(null);
  const s = useRef(null);
  const [c, l] = useState(zn);
  const [u, d] = useState({
    words: 0,
    chars: 0,
  });
  const [f, p] = useState(null);
  const [m, h] = useState("");
  const te = useRef(onChange);
  te.current = onChange;
  const g = () => {
    const e = o.current?.innerText ?? "";
    d({
      words: (e.match(/\S+/g) ?? []).length,
      chars: e.replace(/\n/g, "").length,
    });
  };
  useLayoutEffect(() => {
    if (o.current) {
      o.current.innerHTML = Vn(doc);
      g();
    }
  }, []);
  const _ = (e) => {
    const t = o.current;
    const n = window.getSelection()?.anchorNode;
    const r = (n instanceof Element ? n : n?.parentElement)?.closest(e);
    return t && r && t.contains(r) && r !== t ? r : null;
  };
  useEffect(() => {
    const e = () => {
      const e = o.current;
      const t = window.getSelection();
      if (!e || !t?.rangeCount || !e.contains(t.anchorNode)) return;
      s.current = t.getRangeAt(0).cloneRange();
      const n = _("h1, h2, h3, blockquote");
      const r = _("ul, ol");
      l({
        block: n?.tagName.toLowerCase() ?? "p",
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        strike: document.queryCommandState("strikeThrough"),
        code: !!_("code"),
        link: !!_("a"),
        ul: r?.tagName === "UL" && !r.hasAttribute("data-check"),
        ol: r?.tagName === "OL",
        check: !!r?.hasAttribute("data-check"),
      });
    };
    document.addEventListener("selectionchange", e);
    return () => document.removeEventListener("selectionchange", e);
  }, []);
  const v = (e) => {
    h("");
    window.setTimeout(() => h(e), 30);
  };
  const y = () => {
    const e = o.current;
    if (!e) return;
    const t = window.getSelection();
    if (document.activeElement === e && t?.rangeCount && e.contains(t.anchorNode)) return;
    e.focus({
      preventScroll: true,
    });
    const n = s.current;
    if (n && e.contains(n.startContainer) && t) {
      t.removeAllRanges();
      t.addRange(n);
    }
  };
  const b = () => {
    if (o.current) {
      g();
      te.current(o.current.innerHTML);
      document.dispatchEvent(new Event("selectionchange"));
    }
  };
  const x = (e, t) => {
    y();
    document.execCommand(e, false, t);
    b();
  };
  const S = (e) => {
    y();
    if (_("li") && e !== "p") {
      document.execCommand(_("ol") ? "insertOrderedList" : "insertUnorderedList");
    }
    document.execCommand("formatBlock", false, `<${e === c.block && e !== "p" ? "p" : e}>`);
    b();
  };
  const C = (e) => {
    y();
    const t = _("ul, ol");
    const n = !!t?.hasAttribute("data-check");
    if (e === "check") {
      if (n) {
        document.execCommand("insertUnorderedList");
      } else {
        if (t?.tagName !== "UL") {
          document.execCommand("insertUnorderedList");
        }
        _("ul")?.setAttribute("data-check", "");
      }
    } else {
      if (e === "ul" && n && t) {
        t.removeAttribute("data-check");
        t.querySelectorAll(":scope > li[data-done]").forEach((e) => e.removeAttribute("data-done"));
      } else {
        document.execCommand(e === "ul" ? "insertUnorderedList" : "insertOrderedList");
        _("ol")?.removeAttribute("data-check");
      }
    }
    b();
  };
  const w = () => {
    y();
    const e = _("code");
    const t = window.getSelection();
    if (t) {
      if (e) {
        const n = document.createRange();
        n.selectNode(e);
        t.removeAllRanges();
        t.addRange(n);
        document.execCommand("insertText", false, e.textContent ?? "");
      } else if (!t.isCollapsed) document.execCommand("insertHTML", false, `<code>${Bn(t.toString())}</code>`);
      else return v("Select some text first");
      b();
    }
  };
  const O = () => {
    y();
    const e = window.getSelection();
    document.execCommand("removeFormat");
    document.execCommand("unlink");
    const t = e?.rangeCount ? e.getRangeAt(0) : null;
    o.current?.querySelectorAll("code").forEach((e) => {
      if (t && (t.intersectsNode(e) || e.contains(t.startContainer))) {
        e.replaceWith(document.createTextNode(e.textContent ?? ""));
      }
    });
    b();
    v("Formatting cleared");
  };
  const k = (e) => {
    const t = !e.hasAttribute("data-done");
    e.toggleAttribute("data-done", t);
    b();
    v(t ? "Checked" : "Unchecked");
  };
  const re = (e) => {
    if (!e) {
      y();
    }
    const t = _("a");
    p({
      url: t?.getAttribute("href") ?? "",
      had: !!t,
      fromKey: e,
    });
  };
  const ie = (e) => {
    const t = e.trim();
    p(null);
    y();
    const n = window.getSelection();
    const r = _("a");
    if (r && n) {
      const e = document.createRange();
      e.selectNodeContents(r);
      n.removeAllRanges();
      n.addRange(e);
    }
    if (!t) document.execCommand("unlink");
    else {
      const e = /^([a-z][a-z0-9+.-]*:|\/|#)/i.test(t) ? t : `https://${t}`;
      if (n?.isCollapsed) {
        document.execCommand("insertHTML", false, `<a href="${Bn(e)}">${Bn(t)}</a>`);
      } else {
        document.execCommand("createLink", false, e);
      }
    }
    b();
  };
  const A = () => {
    const e = o.current;
    const t = window.getSelection();
    if (!e || !t?.isCollapsed || !t.anchorNode || _("li")) return;
    let n = t.anchorNode;
    for (; n.parentNode && n.parentNode !== e;) n = n.parentNode;
    const r = _("p, div, h1, h2, h3, blockquote");
    const i = document.createRange();
    if (r) {
      i.setStart(r, 0);
    } else {
      i.setStartBefore(n);
    }
    i.setEnd(t.anchorNode, t.anchorOffset);
    const a = i.toString().replace(/ /g, " ");
    const s = a.endsWith(" ") ? Hn[a.slice(0, -1)] : undefined;
    if (s) {
      t.removeAllRanges();
      t.addRange(i);
      document.execCommand("delete");
      if (s === "ul" || s === "ol" || s === "check") {
        C(s);
      } else {
        document.execCommand("formatBlock", false, `<${s}>`);
      }
    }
  };
  const j = (e) => {
    const t = e.metaKey || e.ctrlKey;
    if (jn(e)) {
      e.preventDefault();
      const t = window.getSelection();
      const n = t?.rangeCount ? t.getRangeAt(0).getBoundingClientRect() : null;
      if (n && (n.width || n.height)) {
        M.open(n.left, n.bottom + 4, "doc", o.current);
      } else {
        M.openOn(o.current, "doc", o.current);
      }
      return;
    }
    if (t && !e.altKey) {
      const t = e.key.toLowerCase();
      const n = e.shiftKey
        ? {
            Digit7: () => C("ol"),
            Digit8: () => C("ul"),
            Digit9: () => C("check"),
            KeyX: () => x("strikeThrough"),
          }[e.code]
        : {
            b: () => x("bold"),
            i: () => x("italic"),
            u: () => x("underline"),
            k: () => re(true),
            e: w,
          }[t];
      if (n) {
        e.preventDefault();
        e.stopPropagation();
        return n();
      }
      if (e.key === "Enter") {
        const t = _("ul[data-check] > li");
        if (t) {
          e.preventDefault();
          k(t);
        }
      }
      return;
    }
    if (e.key === "Tab" && _("li")) {
      e.preventDefault();
      const t = !!_("ul[data-check]");
      document.execCommand(e.shiftKey ? "outdent" : "indent");
      if (t) {
        _("ul")?.setAttribute("data-check", "");
      }
      b();
    }
  };
  const M = useMn();
  const N = (e, t) => {
    const n = window.getSelection();
    if (
      !n ||
      (!n.isCollapsed &&
        n.rangeCount > 0 &&
        [...n.getRangeAt(0).getClientRects()].some((n) => e >= n.left && e <= n.right && t >= n.top && t <= n.bottom))
    )
      return;
    const r = document.caretRangeFromPoint?.(e, t);
    if (r && o.current?.contains(r.startContainer)) {
      n.removeAllRanges();
      n.addRange(r);
      if (
        /\S/.test(r.startContainer.textContent?.[r.startOffset] ?? "") ||
        /\S/.test(r.startContainer.textContent?.[r.startOffset - 1] ?? "")
      ) {
        n.modify("move", "forward", "character");
        n.modify("move", "backward", "word");
        n.modify("extend", "forward", "word");
      }
    }
  };
  const ae = async () => {
    const e = await In();
    if (e === null) return v(`Press ${Q}V to paste – the browser keeps the clipboard to itself here`);
    y();
    document.execCommand("insertText", false, e);
    b();
  };
  const oe = () => {
    if (c.ul || c.ol || c.check) {
      C(c.check ? "check" : c.ol ? "ol" : "ul");
    } else {
      S("p");
    }
  };
  const se = () => {
    const e = window.getSelection();
    const t = !!e && !e.isCollapsed && !!o.current?.contains(e.anchorNode);
    const n = c.ul || c.ol || c.check;
    return [
      {
        label: "Cut",
        icon: Scissor01Icon,
        keys: `${Q}X`,
        disabled: !t,
        onSelect: () => x("cut"),
      },
      {
        label: "Copy",
        icon: Copy01Icon,
        keys: `${Q}C`,
        disabled: !t,
        onSelect: () => x("copy"),
      },
      {
        label: "Paste",
        icon: ClipboardIcon,
        keys: `${Q}V`,
        onSelect: ae,
      },
      {
        label: "Format",
        icon: TextFontIcon,
        divider: true,
        submenu: [
          {
            label: "Bold",
            icon: TextBoldIcon,
            keys: `${Q}B`,
            checked: c.bold,
            onSelect: () => x("bold"),
          },
          {
            label: "Italic",
            icon: TextItalicIcon,
            keys: `${Q}I`,
            checked: c.italic,
            onSelect: () => x("italic"),
          },
          {
            label: "Underline",
            icon: UnderlineIcon,
            keys: `${Q}U`,
            checked: c.underline,
            onSelect: () => x("underline"),
          },
        ],
      },
      {
        label: "Turn into",
        icon: TextSelectionIcon,
        submenu: [
          ...Rn.map((e) => ({
            label: e.label,
            icon: e.icon,
            checked: !n && c.block === e.id,
            onSelect: () => (e.id === "p" ? oe() : S(e.id)),
          })),
          {
            label: "Bulleted list",
            icon: LeftToRightListBulletIcon,
            keys: `${En}${Q}8`,
            checked: c.ul,
            divider: true,
            onSelect: () => !c.ul && C("ul"),
          },
          {
            label: "Numbered list",
            icon: LeftToRightListNumberIcon,
            keys: `${En}${Q}7`,
            checked: c.ol,
            onSelect: () => !c.ol && C("ol"),
          },
          {
            label: "Checklist",
            icon: CheckListIcon,
            keys: `${En}${Q}9`,
            checked: c.check,
            onSelect: () => !c.check && C("check"),
          },
        ],
      },
      {
        label: "Link…",
        icon: Link01Icon,
        keys: `${Q}K`,
        divider: true,
        onSelect: () => re(true),
      },
      {
        label: "Select all",
        icon: CursorTextIcon,
        keys: `${Q}A`,
        onSelect: () => x("selectAll"),
      },
    ];
  };
  const ce = width >= 470;
  const P = width >= 330;
  const F = Rn.find((e) => e.id === c.block) ?? Rn[0];
  const I = [
    ...(ce
      ? []
      : [
          {
            label: "Bulleted list",
            icon: LeftToRightListBulletIcon,
            shortcut: `${En}${Q}8`,
            onSelect: () => C("ul"),
          },
          {
            label: "Numbered list",
            icon: LeftToRightListNumberIcon,
            shortcut: `${En}${Q}7`,
            onSelect: () => C("ol"),
          },
          {
            label: "Checklist",
            icon: CheckListIcon,
            shortcut: `${En}${Q}9`,
            onSelect: () => C("check"),
          },
        ]),
    {
      label: "Strikethrough",
      icon: TextStrikethroughIcon,
      shortcut: `${En}${Q}X`,
      divider: !ce,
      onSelect: () => x("strikeThrough"),
    },
    {
      label: "Inline code",
      icon: SourceCodeIcon,
      shortcut: `${Q}E`,
      onSelect: w,
    },
    {
      label: "Clear formatting",
      icon: RemoveFormattingIcon,
      divider: true,
      onSelect: O,
    },
  ];
  const le = (e, t) => `${mn.format(e)} ${t}${e === 1 ? "" : "s"}`;
  return (
    <div className="ui-asw-dc">
      <Tip label="Formatting" className="ui-asw-dc__tools">
        <span className="ui-asw-tb__group">
          <Tool icon={Undo02Icon} label="Undo" keys={`${Q}Z`} onClick={() => x("undo")} />
          <Tool icon={Redo02Icon} label="Redo" keys={`${En}${Q}Z`} onClick={() => x("redo")} />
        </span>
        <span className="ui-asw-tb__group">
          <ToolAnchor
            icon={F.icon}
            label="Block style"
            text={P ? F.label : undefined}
            items={Rn.map((e) => ({
              label: e.label,
              icon: e.icon,
              checked: e.id === c.block,
              onSelect: () => S(e.id),
            }))}
          />
        </span>
        <span className="ui-asw-tb__group">
          <Tool icon={TextBoldIcon} label="Bold" keys={`${Q}B`} pressed={c.bold} onClick={() => x("bold")} />
          <Tool icon={TextItalicIcon} label="Italic" keys={`${Q}I`} pressed={c.italic} onClick={() => x("italic")} />
          <Tool
            icon={UnderlineIcon}
            label="Underline"
            keys={`${Q}U`}
            pressed={c.underline}
            onClick={() => x("underline")}
          />
          <span className="ui-as-anchor">
            <Tool
              icon={Link01Icon}
              label="Link"
              keys={`${Q}K`}
              pressed={c.link}
              onClick={() => (f ? p(null) : re(false))}
            />
            <ShellPopover
              open={!!f}
              onClose={() => {
                const e = f?.fromKey;
                p(null);
                if (e) {
                  window.setTimeout(y);
                }
              }}
              className="ui-asw-linkpop"
            >
              {f && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    ie(new FormData(e.currentTarget).get("url")?.toString() ?? "");
                  }}
                >
                  <input
                    name="url"
                    type="text"
                    inputMode="url"
                    autoFocus={true}
                    defaultValue={f.url}
                    placeholder="Paste or type a link"
                    aria-label="Link address"
                    spellCheck={false}
                  />
                  {f.had && (
                    <button type="button" className="ui-asw-btn ui-asw-btn--quiet" onClick={() => ie("")}>
                      Remove
                    </button>
                  )}
                  <button type="submit" className="ui-asw-btn">
                    Apply
                  </button>
                </form>
              )}
            </ShellPopover>
          </span>
          {ce && (
            <>
              <Tool
                icon={TextStrikethroughIcon}
                label="Strikethrough"
                keys={`${En}${Q}X`}
                pressed={c.strike}
                onClick={() => x("strikeThrough")}
              />
              <Tool icon={SourceCodeIcon} label="Inline code" keys={`${Q}E`} pressed={c.code} onClick={w} />
            </>
          )}
        </span>
        {ce && (
          <span className="ui-asw-tb__group">
            <Tool
              icon={LeftToRightListBulletIcon}
              label="Bulleted list"
              keys={`${En}${Q}8`}
              pressed={c.ul}
              onClick={() => C("ul")}
            />
            <Tool
              icon={LeftToRightListNumberIcon}
              label="Numbered list"
              keys={`${En}${Q}7`}
              pressed={c.ol}
              onClick={() => C("ol")}
            />
            <Tool
              icon={CheckListIcon}
              label="Checklist"
              keys={`${En}${Q}9`}
              pressed={c.check}
              onClick={() => C("check")}
            />
          </span>
        )}
        <span className="ui-asw-tb__group">
          {ce ? (
            <Tool icon={RemoveFormattingIcon} label="Clear formatting" onClick={O} />
          ) : (
            <ToolAnchor icon={MoreHorizontalIcon} label="More formatting" items={I} align="end" />
          )}
        </span>
      </Tip>
      <div
        ref={o}
        className="ui-asw-doc"
        contentEditable={true}
        suppressContentEditableWarning={true}
        role="textbox"
        aria-multiline="true"
        aria-label={`${name}, document`}
        spellCheck={true}
        onFocus={() => document.execCommand("defaultParagraphSeparator", false, "p")}
        onKeyDown={j}
        onInput={(e) => {
          const t = e.nativeEvent;
          if (t.inputType === "insertText" && t.data === " ") {
            A();
          }
          if (t.inputType === "insertParagraph") {
            _("ul[data-check] > li")?.removeAttribute("data-done");
          }
          b();
        }}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          N(e.clientX, e.clientY);
          M.open(e.clientX, e.clientY, "doc", o.current);
        }}
        onPointerDown={(e) => {
          const t = e.target.closest("ul[data-check] > li");
          if (!t) return;
          const n = t.getBoundingClientRect();
          if (e.clientX - n.left < 22 && e.clientY - n.top < 22) {
            e.preventDefault();
            k(t);
          }
        }}
      />
      {M.render(() => ({
        label: "Edit",
        items: se(),
      }))}
      <p className="ui-asw-dc__foot ui-asw-num">
        {le(u.words, "word")}
        <i aria-hidden="true">{" · "}</i>
        {le(u.chars, "character")}
        {edited && (
          <>
            <i aria-hidden="true">{" · "}</i>Edited
          </>
        )}
      </p>
      <span className="ui-asw-sr" role="status" aria-live="polite">
        {m}
      </span>
    </div>
  );
}
const Wn = 26;
const Gn = 22;
const Kn = 30;
const qn = 76;
const Jn = (e) => {
  let t = "";
  for (let n = e + 1; n > 0; n = Math.floor((n - 1) / 26)) t = String.fromCharCode(65 + ((n - 1) % 26)) + t;
  return t;
};
const Yn = (e) => [...e.toUpperCase()].reduce((e, t) => e * 26 + t.charCodeAt(0) - 64, 0) - 1;
const Xn = (e, t) => `${Jn(t)}${e + 1}`;
const Zn = (e) => ({
  r1: Math.min(e.r, e.r2),
  r2: Math.max(e.r, e.r2),
  c1: Math.min(e.c, e.c2),
  c2: Math.max(e.c, e.c2),
});
const Qn = (e) => typeof e == "object" && !!e && "err" in e;
const $n = (e) => !!e && (e.bold !== undefined || (!!e.format && e.format !== "general"));
const er = /^\s*([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|[+-]?\.\d+)\s*(%?)\s*([A-Za-zµ/]{0,4})\s*$/;
const tr = (e) => {
  const t = er.exec(e);
  if (!t) return null;
  const n = parseFloat(t[1].replace(/,/g, ""));
  return t[2] ? n / 100 : n;
};
const nr = (e) => {
  const t = er.exec(e);
  return !!t && !t[3];
};
function rr(e) {
  const t = [];
  let n = 0;
  for (; n < e.length;) {
    const r = e.slice(n);
    let i;
    if (!(i = /^\s+/.exec(r))) {
      if ((i = /^#REF!/i.exec(r)))
        t.push({
          t: "referr",
        });
      else if ((i = /^"((?:[^"]|"")*)"/.exec(r)))
        t.push({
          t: "str",
          v: i[1].replace(/""/g, '"'),
        });
      else if ((i = /^\$?([A-Za-z]{1,3})\$?(\d+)(?![A-Za-z0-9_(])/.exec(r)))
        t.push({
          t: "ref",
          r: i[2] - 1,
          c: Yn(i[1]),
        });
      else if ((i = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(r)))
        t.push({
          t: "num",
          v: parseFloat(i[0]),
        });
      else if ((i = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(r)))
        t.push({
          t: "id",
          v: i[0].toUpperCase(),
        });
      else if ((i = /^(?:<=|>=|<>|[-+*/^&=<>%(),:])/.exec(r)))
        t.push({
          t: i[0],
        });
      else
        throw {
          err: "#NAME?",
        };
    }
    n += i[0].length;
  }
  return t;
}
const ir = ["=", "<>", "<", ">", "<=", ">="];
function ar(e) {
  const t = rr(e);
  let n = 0;
  const r = (e) => t[n]?.t === e;
  const i = (e) => {
    if (!r(e))
      throw {
        err: "#NAME?",
      };
    return t[n++];
  };
  const a = (e, r) => () => {
    let i = e();
    for (; t[n] && r.includes(t[n].t);)
      i = {
        k: "bin",
        op: t[n++].t,
        a: i,
        b: e(),
      };
    return i;
  };
  const o = () => {
    const e = t[n++];
    if (!e)
      throw {
        err: "#NAME?",
      };
    if (e.t === "num" || e.t === "str")
      return {
        k: "lit",
        v: e.v,
      };
    if (e.t === "referr")
      return {
        k: "lit",
        v: {
          err: "#REF!",
        },
      };
    if (e.t === "ref") {
      if (!r(":"))
        return {
          k: "ref",
          r: e.r,
          c: e.c,
        };
      n++;
      const t = i("ref");
      return {
        k: "range",
        r1: Math.min(e.r, t.r),
        c1: Math.min(e.c, t.c),
        r2: Math.max(e.r, t.r),
        c2: Math.max(e.c, t.c),
      };
    }
    if (e.t === "id") {
      if (r("(")) {
        n++;
        const t = [];
        if (!r(")"))
          for (t.push(l()); r(",");) {
            n++;
            t.push(l());
          }
        i(")");
        return {
          k: "fn",
          name: e.v,
          args: t,
        };
      }
      return e.v === "TRUE" || e.v === "FALSE"
        ? {
            k: "lit",
            v: e.v === "TRUE",
          }
        : {
            k: "lit",
            v: {
              err: "#NAME?",
            },
          };
    }
    if (e.t === "(") {
      const e = l();
      i(")");
      return e;
    }
    throw {
      err: "#NAME?",
    };
  };
  const s = () => {
    let e = o();
    for (; r("%");) {
      n++;
      e = {
        k: "bin",
        op: "/",
        a: e,
        b: {
          k: "lit",
          v: 100,
        },
      };
    }
    return e;
  };
  const c = () =>
    r("-") || r("+")
      ? {
          k: "un",
          op: t[n++].t,
          a: c(),
        }
      : s();
  const l = a(a(a(a(a(c, ["^"]), ["*", "/"]), ["+", "-"]), ["&"]), ir);
  const u = l();
  if (n < t.length)
    throw {
      err: "#NAME?",
    };
  return u;
}
function or(e) {
  const t = new Map();
  const n = new Set();
  const r = (r, i) => {
    if (r < 0 || i < 0 || i > 16383)
      return {
        err: "#REF!",
      };
    const a = r * 16384 + i;
    const o = t.get(a);
    if (o !== undefined) return o;
    if (n.has(a))
      return {
        err: "#REF!",
      };
    const s = e(r, i);
    let c;
    if (s.startsWith("=") && s.length > 1) {
      n.add(a);
      c = p(s.slice(1));
      n.delete(a);
    } else {
      c = s.trim() ? (tr(s) ?? s) : null;
    }
    t.set(a, c);
    return c;
  };
  const i = (e) => {
    if (Array.isArray(e))
      throw {
        err: "#VALUE!",
      };
    return e;
  };
  const a = (e) => {
    const t = i(e);
    if (t === null) return 0;
    if (typeof t == "number") return t;
    if (typeof t == "boolean") return +!!t;
    if (Qn(t)) throw t;
    const n = tr(t);
    if (n === null)
      throw {
        err: "#VALUE!",
      };
    return n;
  };
  const o = (e) => {
    const t = i(e);
    if (Qn(t)) throw t;
    return t === null ? "" : typeof t == "boolean" ? (t ? "TRUE" : "FALSE") : String(t);
  };
  const s = (e) => (typeof e == "number" ? 1 : typeof e == "string" ? 2 : 3);
  const c = (e, t) => {
    if (Qn(e)) throw e;
    if (Qn(t)) throw t;
    const n = (e) => (typeof e == "string" ? "" : typeof e != "boolean" && 0);
    const r = e === null ? n(t) : e;
    const i = t === null ? n(e) : t;
    return s(r) === s(i)
      ? typeof r == "string"
        ? r.toLowerCase().localeCompare(String(i).toLowerCase())
        : Number(r) - Number(i)
      : s(r) - s(i);
  };
  const l = (e) => {
    const t = [];
    for (const n of e) {
      const e = f(n);
      if (Array.isArray(e))
        for (const n of e) {
          if (Qn(n)) throw n;
          if (typeof n == "number") {
            t.push(n);
          }
        }
      else {
        if (n.k === "ref") {
          if (typeof e == "number") {
            t.push(e);
          }
        } else {
          t.push(a(e));
        }
      }
    }
    return t;
  };
  const u = (e, t) => {
    let n = 0;
    for (const r of e) {
      let e;
      try {
        e = f(r);
      } catch {
        continue;
      }
      for (const r of Array.isArray(e) ? e : [e]) {
        if (t ? r !== null && r !== "" : typeof r == "number") {
          n++;
        }
      }
    }
    return n;
  };
  const d = (e, t) => {
    const n = (e) => e.reduce((e, t) => e + t, 0);
    switch (e) {
      case "SUM":
        return n(l(t));
      case "AVERAGE": {
        const e = l(t);
        if (!e.length)
          throw {
            err: "#DIV/0!",
          };
        return n(e) / e.length;
      }
      case "MIN":
      case "MAX": {
        const n = l(t);
        return n.length ? (e === "MIN" ? Math.min(...n) : Math.max(...n)) : 0;
      }
      case "COUNT":
        return u(t, false);
      case "COUNTA":
        return u(t, true);
      case "ABS":
        if (t.length !== 1)
          throw {
            err: "#VALUE!",
          };
        return Math.abs(a(f(t[0])));
      case "ROUND": {
        if (t.length < 1 || t.length > 2)
          throw {
            err: "#VALUE!",
          };
        const e = a(f(t[0]));
        const n = 10 ** Math.trunc(t[1] ? a(f(t[1])) : 0);
        return (Math.sign(e) * Math.round(Math.abs(e) * n * (1 + 2 ** -52))) / n;
      }
      case "IF": {
        if (t.length < 2 || t.length > 3)
          throw {
            err: "#VALUE!",
          };
        const e = i(f(t[0]));
        if (Qn(e)) throw e;
        if (typeof e == "string")
          throw {
            err: "#VALUE!",
          };
        const n = typeof e == "boolean" ? e : !!e;
        const r = n ? t[1] : t[2];
        if (!r) return n ? 0 : false;
        const a = i(f(r));
        return a === null ? 0 : a;
      }
      default:
        throw {
          err: "#NAME?",
        };
    }
  };
  const f = (e) => {
    switch (e.k) {
      case "lit":
        if (Qn(e.v)) throw e.v;
        return e.v;
      case "ref": {
        const t = r(e.r, e.c);
        if (Qn(t)) throw t;
        return t;
      }
      case "range": {
        if (e.r1 < 0 || e.c1 < 0)
          throw {
            err: "#REF!",
          };
        const t = [];
        for (let n = e.r1; n <= e.r2; n++) for (let i = e.c1; i <= e.c2; i++) t.push(r(n, i));
        return t;
      }
      case "un": {
        const t = a(f(e.a));
        return e.op === "-" ? -t : t;
      }
      case "fn":
        return d(e.name, e.args);
      case "bin": {
        if (e.op === "&") return o(f(e.a)) + o(f(e.b));
        if (ir.includes(e.op)) {
          const t = c(i(f(e.a)), i(f(e.b)));
          return {
            "=": t === 0,
            "<>": t !== 0,
            "<": t < 0,
            ">": t > 0,
            "<=": t <= 0,
            ">=": t >= 0,
          }[e.op];
        }
        const t = a(f(e.a));
        const n = a(f(e.b));
        if (e.op === "+") return t + n;
        if (e.op === "-") return t - n;
        if (e.op === "*") return t * n;
        if (e.op === "^") return t ** n;
        if (n === 0)
          throw {
            err: "#DIV/0!",
          };
        return t / n;
      }
    }
  };
  const p = (e) => {
    try {
      const t = i(f(ar(e)));
      return typeof t == "number" && !Number.isFinite(t)
        ? {
            err: "#NUM!",
          }
        : t === null
          ? 0
          : t;
    } catch (e) {
      return Qn(e)
        ? {
            err: e.err,
          }
        : {
            err: "#NAME?",
          };
    }
  };
  return r;
}
const sr = {
  general: {
    label: "General",
    icon: TextFontIcon,
    f: new Intl.NumberFormat("en", {
      maximumFractionDigits: 10,
    }),
  },
  number: {
    label: "Number",
    icon: TextNumberSignIcon,
    f: new Intl.NumberFormat("en", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  },
  percent: {
    label: "Percent",
    icon: PercentIcon,
    f: new Intl.NumberFormat("en", {
      style: "percent",
      maximumFractionDigits: 2,
    }),
  },
  currency: {
    label: "Currency",
    icon: CurrencyIcon,
    f: new Intl.NumberFormat("en", {
      style: "currency",
      currency: "USD",
    }),
  },
};
const cr = new Intl.NumberFormat("en", {
  maximumFractionDigits: 4,
});
const lr = (e, t, n = "general") =>
  Qn(t)
    ? t.err
    : typeof t == "boolean"
      ? t
        ? "TRUE"
        : "FALSE"
      : t === null
        ? ""
        : typeof t == "number"
          ? !e.startsWith("=") && (n === "general" || !nr(e))
            ? e
            : sr[n].f.format(t)
          : t;
const ur = (e) =>
  Array.from(
    {
      length: e,
    },
    () => "",
  );
const dr = (e, t) => {
  const n = Math.max(1, ...e.map((e) => e.length));
  const r = e.map((e) =>
    Array.from(
      {
        length: n,
      },
      (t, n) => e[n] ?? "",
    ),
  );
  return {
    data: r,
    style: r.map((e, n) => e.map((e, r) => t?.styles?.[`${n}:${r}`])),
    widths: t?.widths ?? [],
  };
};
const fr = (e) => {
  let t = 0;
  let n = 0;
  e.data.forEach((r, i) =>
    r.forEach((r, a) => {
      if (r !== "" || $n(e.style[i]?.[a])) {
        t = Math.max(t, i + 1);
        n = Math.max(n, a + 1);
      }
    }),
  );
  const r = {};
  e.style.forEach((e, t) => e?.forEach((e, n) => $n(e) && (r[`${t}:${n}`] = e)));
  return {
    table: t ? e.data.slice(0, t).map((e) => e.slice(0, n)) : [[""]],
    sheet: {
      widths: e.widths,
      styles: r,
    },
  };
};
const pr = (e, t) => {
  const n = Math.max(e.data[0]?.length ?? 0, ...t.map((e) => e.c + 1));
  const r = Math.max(e.data.length, ...t.map((e) => e.r + 1));
  const i = Array.from(
    {
      length: r,
    },
    (t, r) => {
      const i = e.data[r] ?? [];
      return i.length < n ? [...i, ...ur(n - i.length)] : i;
    },
  );
  const a = Array.from(
    {
      length: r,
    },
    (t, n) => e.style[n] ?? [],
  );
  const o = new Set();
  for (const e of t) {
    if (!o.has(e.r)) {
      i[e.r] = [...i[e.r]];
      a[e.r] = [...a[e.r]];
      o.add(e.r);
    }
    if (e.v !== undefined) {
      i[e.r][e.c] = e.v;
    }
    if (e.s !== undefined) {
      a[e.r][e.c] = e.s;
    }
  }
  return {
    ...e,
    data: i,
    style: a,
  };
};
const mr = /(?<![A-Za-z0-9_$.])(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?::(\$?)([A-Za-z]{1,3})(\$?)(\d+))?(?![A-Za-z0-9_(])/g;
const hr = (e, t) =>
  e
    .split(/("(?:[^"]|"")*")/)
    .map((e, n) =>
      n % 2
        ? e
        : e.replace(mr, (e, n, r, i, a, o, s, c, l) => {
            const u = t(a - 1, Yn(r), s === undefined ? "one" : "start", !!i, !!n);
            if (s === undefined) return u ? `${n}${Jn(u[1])}${i}${u[0] + 1}` : "#REF!";
            const d = t(l - 1, Yn(s), "end", !!c, !!o);
            return !u || !d || u[0] > d[0] || u[1] > d[1]
              ? "#REF!"
              : `${n}${Jn(u[1])}${i}${u[0] + 1}:${o}${Jn(d[1])}${c}${d[0] + 1}`;
          }),
    )
    .join("");
const gr = (e, t) =>
  e.map((e) => (e.some((e) => e.startsWith("=")) ? e.map((e) => (e.startsWith("=") ? hr(e, t) : e)) : e));
const _r = (e, t, n) =>
  e.startsWith("=")
    ? hr(e, (e, r, i, a, o) => ((a ? e : e + t) < 0 || (o ? r : r + n) < 0 ? null : [a ? e : e + t, o ? r : r + n]))
    : e;
const vr = (e, t, n) => {
  const r = e.data[0]?.length ?? 1;
  const i = Array.from(
    {
      length: e.data.length,
    },
    (t, n) => [...(e.style[n] ?? [])],
  );
  if (t === "row") {
    const t = [...e.data];
    for (; t.length < n;) {
      t.push(ur(r));
      i.push([]);
    }
    t.splice(n, 0, ur(r));
    i.splice(n, 0, []);
    return {
      ...e,
      data: gr(t, (e, t) => [e >= n ? e + 1 : e, t]),
      style: i,
    };
  }
  const a = e.data.map((e) => {
    const t = e.length < n ? [...e, ...ur(n - e.length)] : [...e];
    t.splice(n, 0, "");
    return t;
  });
  i.forEach((e) => e.length >= n && e.splice(n, 0, undefined));
  const o = [...e.widths];
  if (o.length >= n) {
    o.splice(n, 0, qn);
  }
  return {
    data: gr(a, (e, t) => [e, t >= n ? t + 1 : t]),
    style: i,
    widths: o,
  };
};
const yr = (e, t, n, r) => {
  const i = r - n + 1;
  const a = (e, t) => (e < n ? e : e > r ? e - i : t === "start" ? n : t === "end" ? n - 1 : null);
  if (t === "row") {
    const t = (e, t) => t < n || t > r;
    const i = (e, t, n) => {
      const r = a(e, n);
      return r === null || r < 0 ? null : [r, t];
    };
    return {
      ...e,
      data: gr(e.data.filter(t), i),
      style: Array.from(
        {
          length: e.data.length,
        },
        (t, n) => e.style[n] ?? [],
      ).filter(t),
    };
  }
  const o = (e, t) => t < n || t > r;
  const s = (e, t, n) => {
    const r = a(t, n);
    return r === null || r < 0 ? null : [e, r];
  };
  const c = e.data.map((e) => e.filter(o));
  return {
    data: gr(c[0]?.length ? c : c.map(() => [""]), s),
    style: e.style.map((e) => (e ?? []).filter(o)),
    widths: e.widths.filter(o),
  };
};
const br = (e, t, n, r) => {
  const i = e.data.findIndex((e, t) => t > 0 && e.every((e) => e === ""));
  const a = i < 0 ? e.data.length : i;
  if (a < 3) return e;
  const o = Array.from(
    {
      length: e.data.length,
    },
    (t, n) => e.style[n] ?? [],
  );
  const s = (e) => {
    const n = r(e, t);
    return n === null || n === "" ? null : n;
  };
  const c = Array.from(
    {
      length: a - 1,
    },
    (e, t) => t + 1,
  ).sort((e, t) => {
    const r = s(e);
    const i = s(t);
    if (r === null || i === null) return r === i ? e - t : r === null ? 1 : -1;
    if (typeof r == "number" && typeof i == "number") return (r - i) * n || e - t;
    if ((typeof r == "number") != (typeof i == "number")) return (typeof r == "number" ? -1 : 1) * n;
    const a = Qn(r) ? r.err : String(r);
    const o = Qn(i) ? i.err : String(i);
    return (
      a.localeCompare(o, "en", {
        numeric: true,
        sensitivity: "base",
      }) * n || e - t
    );
  });
  return {
    ...e,
    data: [e.data[0], ...c.map((t) => e.data[t]), ...e.data.slice(a)],
    style: [o[0], ...c.map((e) => o[e]), ...o.slice(a)],
  };
};
let xr = null;
const Sr = (e, t, n = 40) => {
  xr ??= document.createElement("canvas").getContext("2d");
  const r = (e, n) => (xr ? ((xr.font = `${n ? 500 : 400} 12px ${t}`), xr.measureText(e).width) : e.length * 7);
  return Math.round(Z(Math.max(0, ...e.map((e) => r(e.text, e.bold))) + 20, n, 320));
};
function Sh({ name, table: t, meta, width, memo, onMemo, onChange }) {
  const c = useId().replace(/:/g, "");
  const l = useRef(null);
  const u = useRef(null);
  const d = useRef(null);
  const f = useRef(null);
  const [p, m] = useState(() => dr(t, meta));
  const h = useRef({
    past: [],
    future: [],
  });
  const [g, _] = useState(
    memo?.sel ?? {
      r: 1,
      c: 0,
      r2: 1,
      c2: 0,
    },
  );
  const [v, y] = useState(null);
  const b = useRef(v);
  b.current = v;
  const [x, S] = useState(null);
  const [C, w] = useState(null);
  const T = useRef(C);
  T.current = C;
  const E = useRef(null);
  const D = useRef(null);
  const O = useRef(false);
  const [k, ie] = useState("");
  const A = p.data.length + 4;
  const j = (p.data[0]?.length ?? 1) + 2;
  const M = (e, t) => p.data[e]?.[t] ?? "";
  const N = (e, t) => p.style[e]?.[t];
  const ae = (e, t) => N(e, t)?.bold ?? e === 0;
  const oe = useMemo(() => or((e, t) => p.data[e]?.[t] ?? ""), [p.data]);
  const se = (e, t) => lr(M(e, t), oe(e, t), N(e, t)?.format);
  const ce = (e) => p.widths[e] ?? qn;
  const P = (e) => {
    let t = Kn;
    for (let n = 0; n < e; n++) t += ce(n);
    return t;
  };
  const F = (e, t) => `${c}-${e}-${t}`;
  const I = Zn(g);
  const le = () => (l.current ? getComputedStyle(l.current).fontFamily : "Inter, system-ui, sans-serif");
  const ue = (e, t, n = 40) => {
    const r = or((t, n) => e.data[t]?.[n] ?? "");
    return Sr(
      e.data.map((n, i) => ({
        text: lr(n[t] ?? "", r(i, t), e.style[i]?.[t]?.format),
        bold: e.style[i]?.[t]?.bold ?? i === 0,
      })),
      le(),
      n,
    );
  };
  useLayoutEffect(() => {
    if (!meta?.widths?.length) {
      m((e) => ({
        ...e,
        widths: (e.data[0] ?? []).map((t, n) => Math.max(qn, ue(e, n))),
      }));
    }
  }, []);
  const de = useRef(g);
  de.current = g;
  const L = useRef(onMemo);
  L.current = onMemo;
  useEffect(
    () => () =>
      L.current({
        sel: de.current,
      }),
    [],
  );
  const fe = (e) => {
    ie("");
    window.setTimeout(() => ie(e), 30);
  };
  const R = (e) => {
    const t = fr(e);
    onChange(t.table, t.sheet);
  };
  const pe = (e, t) => {
    h.current.past.push(p);
    if (h.current.past.length > 100) {
      h.current.past.shift();
    }
    h.current.future = [];
    m(e);
    R(e);
    if (t) {
      fe(t);
    }
  };
  const me = () => {
    const e = h.current.past.pop();
    if (!e) return fe("Nothing to undo");
    h.current.future.push(p);
    m(e);
    R(e);
    fe("Undone");
  };
  const he = () => {
    const e = h.current.future.pop();
    if (!e) return fe("Nothing to redo");
    h.current.past.push(p);
    m(e);
    R(e);
    fe("Redone");
  };
  const ge = (e, t) => {
    const n = Z(e, 0, A - 1);
    const r = Z(t, 0, j - 1);
    _({
      r: n,
      c: r,
      r2: n,
      c2: r,
    });
  };
  const _e = (e, t) =>
    _((n) => ({
      ...n,
      r2: Z(e, 0, A - 1),
      c2: Z(t, 0, j - 1),
    }));
  const be = (e, t, n, r) => {
    const i = (e, t) => e >= 0 && e < A && t >= 0 && t < j;
    const a = (e, t) => M(e, t) !== "";
    let o = e + n;
    let s = t + r;
    if (!i(o, s)) return [e, t];
    if (a(e, t) && a(o, s)) {
      for (; i(o + n, s + r) && a(o + n, s + r);) {
        o += n;
        s += r;
      }
      return [o, s];
    }
    for (; i(o, s) && !a(o, s);) {
      o += n;
      s += r;
    }
    return i(o, s) ? [o, s] : [Z(o, 0, A - 1), Z(s, 0, j - 1)];
  };
  useEffect(() => {
    const e = u.current;
    if (!e) return;
    const t = P(g.c2) - Kn;
    const n = P(g.c2) + ce(g.c2);
    if (t < e.scrollLeft) {
      e.scrollLeft = t;
    } else {
      if (n > e.scrollLeft + e.clientWidth) {
        e.scrollLeft = n - e.clientWidth;
      }
    }
    if (l.current?.contains(document.activeElement)) {
      wn(document.getElementById(F(g.r2, g.c2)));
    }
  }, [g]);
  const xe = (e, t) =>
    y({
      r: g.r,
      c: g.c,
      text: t ?? M(g.r, g.c),
      mode: e,
      from: "cell",
    });
  useLayoutEffect(() => {
    if (v?.from !== "cell") return;
    const e = d.current;
    if (e && document.activeElement !== e) {
      e.focus({
        preventScroll: true,
      });
      e.setSelectionRange(e.value.length, e.value.length);
    }
  }, [v?.from, v?.r, v?.c]);
  const Se = (e = 0, t = 0, n = true) => {
    const r = b.current;
    if (r) {
      b.current = null;
      y(null);
      if (r.text !== M(r.r, r.c)) {
        pe(
          pr(p, [
            {
              r: r.r,
              c: r.c,
              v: r.text,
            },
          ]),
          r.text.startsWith("=")
            ? `${Xn(r.r, r.c)}: ${lr(r.text, or((e, t) => (e === r.r && t === r.c ? r.text : M(e, t)))(r.r, r.c))}`
            : undefined,
        );
      }
      if (e || t) {
        ge(r.r + e, r.c + t);
      }
      if (n) {
        l.current?.focus({
          preventScroll: true,
        });
      }
    }
  };
  const Ce = () => {
    b.current = null;
    y(null);
    l.current?.focus({
      preventScroll: true,
    });
  };
  const we = (e) => {
    e.stopPropagation();
    const t = e.key;
    if (t === "Enter") {
      e.preventDefault();
      Se(e.shiftKey ? -1 : 1, 0);
    } else {
      if (t === "Tab") {
        e.preventDefault();
        Se(0, e.shiftKey ? -1 : 1);
      } else {
        if (t === "Escape") {
          e.preventDefault();
          Ce();
        } else {
          if (b.current?.mode === "enter" && b.current.from === "cell" && t.startsWith("Arrow")) {
            e.preventDefault();
            Se(t === "ArrowDown" ? 1 : t === "ArrowUp" ? -1 : 0, t === "ArrowRight" ? 1 : t === "ArrowLeft" ? -1 : 0);
          }
        }
      }
    }
  };
  const z = () => {
    const e = [];
    for (let t = I.r1; t <= Math.min(I.r2, p.data.length - 1); t++)
      for (let n = I.c1; n <= I.c2; n++) {
        if (M(t, n) !== "") {
          e.push({
            r: t,
            c: n,
            v: "",
          });
        }
      }
    if (e.length) {
      pe(pr(p, e), "Cleared");
    }
  };
  const B = (e, t) => {
    const n = [];
    for (let t = I.r1; t <= Math.min(I.r2, A - 5); t++)
      for (let r = I.c1; r <= Math.min(I.c2, j - 3); r++)
        n.push({
          r: t,
          c: r,
          s: e(N(t, r), t, r),
        });
    if (n.length) {
      pe(pr(p, n), t);
    }
  };
  const Ee = () => {
    const e = !ae(g.r, g.c);
    B(
      (t) => ({
        ...t,
        bold: e,
      }),
      e ? "Bold" : "Not bold",
    );
  };
  const De = (e) =>
    B(
      (t) => ({
        ...t,
        format: e,
      }),
      `${sr[e].label} format`,
    );
  const Oe = (e) => {
    pe(br(p, g.c, e, oe), `Sorted by column ${Jn(g.c)}, ${e === 1 ? "A to Z" : "Z to A"}`);
  };
  const H = (e, t = false) => {
    const n = e === "row" ? (t ? I.r2 + 1 : I.r1) : t ? I.c2 + 1 : I.c1;
    pe(
      vr(p, e, n),
      e === "row"
        ? `Row inserted ${t ? "below" : "above"} ${(t ? I.r2 : I.r1) + 1}`
        : `Column inserted ${t ? "right" : "left"} of ${Jn(t ? I.c2 : I.c1)}`,
    );
    if (!t) {
      _((t) =>
        e === "row"
          ? {
              ...t,
              r: t.r + 1,
              r2: t.r2 + 1,
            }
          : {
              ...t,
              c: t.c + 1,
              c2: t.c2 + 1,
            },
      );
    }
  };
  const ke = (e) => {
    const [t, n] = e === "row" ? [I.r1, I.r2] : [I.c1, I.c2];
    if (!(e === "row" ? t < p.data.length : t < (p.data[0]?.length ?? 0))) return fe("Nothing to delete there");
    const r = yr(p, e, t, n);
    pe(
      r,
      e === "row"
        ? t === n
          ? `Row ${t + 1} deleted`
          : `Rows ${t + 1} to ${n + 1} deleted`
        : t === n
          ? `Column ${Jn(t)} deleted`
          : `Columns ${Jn(t)} to ${Jn(n)} deleted`,
    );
    ge(e === "row" ? t : g.r, e === "row" ? g.c : t);
  };
  const Ae = (e) => {
    const t = [];
    const n = [];
    const r = [];
    for (let e = I.r1; e <= I.r2; e++) {
      t.push([]);
      n.push([]);
      const i = [];
      for (let r = I.c1; r <= I.c2; r++) {
        t[t.length - 1].push(M(e, r));
        n[n.length - 1].push(N(e, r));
        i.push(se(e, r));
      }
      r.push(i.join("\t"));
    }
    const i = r.join("\n");
    D.current = {
      text: i,
      raw: t,
      style: n,
      r: I.r1,
      c: I.c1,
      cut: e,
    };
    const a = (I.r2 - I.r1 + 1) * (I.c2 - I.c1 + 1);
    fe(`${e ? "Cut" : "Copied"} ${a === 1 ? Xn(I.r1, I.c1) : `${mn.format(a)} cells`}`);
    return i;
  };
  const je = (e) => {
    const t = e.replace(/\r\n?/g, "\n").replace(/\n$/, "");
    const n = D.current && D.current.text === t ? D.current : null;
    const r = n ? n.raw : t.split("\n").map((e) => e.split("\t"));
    if (!r.length || (!t && !n)) return;
    let i = p;
    if (n?.cut) {
      const e = [];
      for (let t = 0; t < n.raw.length; t++)
        for (let r = 0; r < n.raw[t].length; r++)
          e.push({
            r: n.r + t,
            c: n.c + r,
            v: "",
            s: undefined,
          });
      i = pr(i, e);
    }
    const a = [];
    for (let e = 0; e < r.length; e++)
      for (let t = 0; t < r[e].length; t++)
        a.push({
          r: I.r1 + e,
          c: I.c1 + t,
          v: n && !n.cut ? _r(r[e][t], I.r1 - n.r, I.c1 - n.c) : r[e][t],
          ...(n
            ? {
                s: n.style[e]?.[t],
              }
            : {}),
        });
    const o = Math.max(...r.map((e) => e.length));
    pe(pr(i, a), `Pasted ${a.length === 1 ? "1 cell" : `${mn.format(a.length)} cells`}`);
    _({
      r: I.r1,
      c: I.c1,
      r2: I.r1 + r.length - 1,
      c2: I.c1 + o - 1,
    });
    if (n?.cut) {
      D.current = null;
    }
  };
  const Fe = () => {
    const e = T.current;
    if ((w(null), !e)) return;
    const t = Math.max(e.r - I.r2, I.r1 - e.r, 0);
    const n = Math.max(e.c - I.c2, I.c1 - e.c, 0);
    if (!t && !n) return;
    const r = I.r2 - I.r1 + 1;
    const i = I.c2 - I.c1 + 1;
    const a =
      t >= n
        ? {
            r1: Math.min(I.r1, e.r),
            r2: Math.max(I.r2, e.r),
            c1: I.c1,
            c2: I.c2,
          }
        : {
            r1: I.r1,
            r2: I.r2,
            c1: Math.min(I.c1, e.c),
            c2: Math.max(I.c2, e.c),
          };
    const o = [];
    for (let e = a.r1; e <= a.r2; e++)
      for (let t = a.c1; t <= a.c2; t++) {
        if (e >= I.r1 && e <= I.r2 && t >= I.c1 && t <= I.c2) continue;
        const n = I.r1 + ((((e - I.r1) % r) + r) % r);
        const a = I.c1 + ((((t - I.c1) % i) + i) % i);
        o.push({
          r: e,
          c: t,
          v: _r(M(n, a), e - n, t - a),
          s: N(n, a),
        });
      }
    pe(pr(p, o), `Filled ${mn.format(o.length)} cells`);
    _({
      r: I.r1,
      c: I.c1,
      r2: a.r1 < I.r1 ? a.r1 : a.r2,
      c2: a.c1 < I.c1 ? a.c1 : a.c2,
    });
  };
  useEffect(() => {
    const e = () => {
      if (E.current === "fill") {
        Fe();
      }
      E.current = null;
    };
    window.addEventListener("pointerup", e);
    return () => window.removeEventListener("pointerup", e);
  });
  const Ie = (e) => (t) => {
    t.preventDefault();
    t.stopPropagation();
    const n = p;
    const r = t.clientX;
    const i = ce(e);
    const a = t.currentTarget;
    const o =
      (u.current && u.current.offsetWidth && u.current.getBoundingClientRect().width / u.current.offsetWidth) || 1;
    a.setPointerCapture(t.pointerId);
    const s = (t) => {
      const r = [...n.widths];
      for (; r.length <= e;) r.push(qn);
      r[e] = Math.round(Z(t, 32, 480));
      return r;
    };
    const c = (e) =>
      m((t) => ({
        ...t,
        widths: s(i + (e.clientX - r) / o),
      }));
    const l = (t) => {
      if ((a.removeEventListener("pointermove", c), a.removeEventListener("pointerup", l), t.clientX === r))
        return m(n);
      const u = {
        ...n,
        widths: s(i + (t.clientX - r) / o),
      };
      h.current.past.push(n);
      h.current.future = [];
      m(u);
      R(u);
      fe(`Column ${Jn(e)} ${u.widths[e]} pixels wide`);
    };
    a.addEventListener("pointermove", c);
    a.addEventListener("pointerup", l);
  };
  const Le = (e) => {
    const t = [...p.widths];
    for (; t.length <= e;) t.push(qn);
    t[e] = ue(p, e);
    pe(
      {
        ...p,
        widths: t,
      },
      `Column ${Jn(e)} fitted`,
    );
  };
  const Re = (e) => {
    if (e.target !== l.current) return;
    const t = e.metaKey || e.ctrlKey;
    if (jn(e)) {
      e.preventDefault();
      return it.openOn(document.getElementById(F(g.r, g.c)), "cells", l.current);
    }
    const n = e.key;
    const r = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }[n];
    if (r) {
      e.preventDefault();
      const [n, i] = r;
      if (e.shiftKey) {
        const [e, r] = t ? be(g.r2, g.c2, n, i) : [g.r2 + n, g.c2 + i];
        return _e(e, r);
      }
      const [a, o] = t ? be(g.r, g.c, n, i) : [g.r + n, g.c + i];
      return ge(a, o);
    }
    if (n === "Tab") {
      const t = g.c + (e.shiftKey ? -1 : 1);
      return t < 0 || t >= j ? undefined : (e.preventDefault(), ge(g.r, t));
    }
    if (n === "Enter") {
      e.preventDefault();
      return ge(g.r + (e.shiftKey ? -1 : 1), g.c);
    }
    if (n === "F2") {
      e.preventDefault();
      return xe("edit");
    }
    if (n === "Delete" || n === "Backspace") {
      e.preventDefault();
      return z();
    }
    if (n === "Home") {
      e.preventDefault();
      return ge(t ? 0 : g.r, 0);
    }
    if (n === "End" && t) {
      e.preventDefault();
      return ge(p.data.length - 1, (p.data[0]?.length ?? 1) - 1);
    }
    if (t && !e.altKey) {
      const t = n.toLowerCase();
      if (t === "a") {
        e.preventDefault();
        _({
          r: 0,
          c: 0,
          r2: p.data.length - 1,
          c2: (p.data[0]?.length ?? 1) - 1,
        });
        fe("All cells selected");
      } else if (t === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          he();
        } else {
          me();
        }
      } else if (t === "y") {
        e.preventDefault();
        he();
      } else if (t === "b") {
        e.preventDefault();
        Ee();
      } else if (t === "c" || t === "x") {
        const e = Ae(t === "x");
        O.current = false;
        window.setTimeout(() => !O.current && navigator.clipboard?.writeText(e).catch(() => {}));
      } else {
        if (t === "v") {
          O.current = false;
          window.setTimeout(async () => {
            if (O.current) return;
            let e;
            try {
              e = await navigator.clipboard.readText();
            } catch {
              e = undefined;
            }
            je(e ?? D.current?.text ?? "");
          });
        }
      }
      return;
    }
    if (n.length === 1 && !e.altKey) {
      e.preventDefault();
      xe("enter", n);
    }
  };
  const W = (e, t, n) => {
    const r = b.current;
    if (r && r.text.startsWith("=") && /[=(+\-*/,:<>&^]$/.test(r.text) && (r.r !== e || r.c !== t)) {
      n.preventDefault();
      y({
        ...r,
        text: r.text + Xn(e, t),
      });
      (r.from === "bar" ? f : d).current?.focus();
      return;
    }
    if (n.button === 0) {
      if (r && (r.r !== e || r.c !== t)) {
        Se(0, 0, false);
      }
      if (!(r && r.r === e && r.c === t)) {
        if (n.shiftKey) {
          _e(e, t);
        } else {
          _({
            r: e,
            c: t,
            r2: e,
            c2: t,
          });
          E.current = "cells";
        }
      }
    }
  };
  const ze = (e, t) => {
    if (t.button === 0) {
      Se(0, 0, false);
      if (t.shiftKey) {
        _((t) => ({
          ...t,
          r: 0,
          r2: A - 1,
          c2: e,
        }));
      } else {
        _({
          r: 0,
          c: e,
          r2: A - 1,
          c2: e,
        });
      }
      E.current = "cols";
    }
  };
  const Be = (e, t) => {
    if (t.button === 0) {
      Se(0, 0, false);
      if (t.shiftKey) {
        _((t) => ({
          ...t,
          c: 0,
          c2: j - 1,
          r2: e,
        }));
      } else {
        _({
          r: e,
          c: 0,
          r2: e,
          c2: j - 1,
        });
      }
      E.current = "rows";
    }
  };
  const G = I.r1 !== I.r2 || I.c1 !== I.c2;
  const Ve = useMemo(() => {
    if (!G) return null;
    const e = [];
    for (let t = I.r1; t <= Math.min(I.r2, p.data.length - 1); t++)
      for (let n = I.c1; n <= I.c2; n++) {
        const r = oe(t, n);
        if (typeof r == "number") {
          e.push(r);
        }
      }
    if (!e.length) return null;
    const t = e.reduce((e, t) => e + t, 0);
    return {
      sum: t,
      avg: t / e.length,
      n: e.length,
    };
  }, [G, I.r1, I.r2, I.c1, I.c2, oe, p.data.length]);
  const He = G ? `${Xn(I.r1, I.c1)}:${Xn(I.r2, I.c2)}` : Xn(g.r, g.c);
  const Ue = N(g.r, g.c)?.format ?? "general";
  const Ge = P(j);
  const Je = {
    left: P(I.c1),
    top: Gn + I.r1 * Wn,
    width: P(I.c2 + 1) - P(I.c1),
    height: (I.r2 - I.r1 + 1) * Wn,
  };
  const [Ye, Xe] = useState(null);
  useLayoutEffect(() => {
    const e = u.current;
    if (!e) return;
    const t = (e, t) => document.getElementById(F(e, t))?.getBoundingClientRect();
    const n = t(I.r1, I.c1);
    const r = t(I.r2, I.c2);
    const i = t(g.r, g.c);
    if (!n || !r || !i) return Xe((e) => (e === null ? e : null));
    const a = e.getBoundingClientRect();
    const o = (e.offsetWidth && a.width / e.offsetWidth) || 1;
    const s = (t) => (t - a.left) / o + e.scrollLeft;
    const c = (t) => (t - a.top) / o + e.scrollTop;
    const l = {
      range: {
        left: s(n.left),
        top: c(n.top),
        width: (r.right - n.left) / o,
        height: (r.bottom - n.top) / o,
      },
      cell: {
        left: s(i.left),
        top: c(i.top),
        width: i.width / o,
        height: i.height / o,
      },
    };
    Xe((e) => (e && JSON.stringify(e) === JSON.stringify(l) ? e : l));
  });
  const Ze = Ye?.range ?? Je;
  const K = C
    ? (() => {
        const e = Math.max(C.r - I.r2, I.r1 - C.r, 0) >= Math.max(C.c - I.c2, I.c1 - C.c, 0);
        const t = e ? Math.min(I.r1, C.r) : I.r1;
        const n = e ? Math.max(I.r2, C.r) : I.r2;
        const r = e ? I.c1 : Math.min(I.c1, C.c);
        const i = e ? I.c2 : Math.max(I.c2, C.c);
        return {
          left: P(r),
          top: Gn + t * Wn,
          width: P(i + 1) - P(r),
          height: (n - t + 1) * Wn,
        };
      })()
    : null;
  const $e = Jn(g.c);
  const et = width >= 360;
  const tt = [
    {
      label: "Insert row above",
      icon: InsertRowUpIcon,
      onSelect: () => H("row"),
    },
    {
      label: "Insert column left",
      icon: InsertColumnLeftIcon,
      onSelect: () => H("col"),
    },
    {
      label: I.r1 === I.r2 ? "Delete row" : "Delete rows",
      icon: RowDeleteIcon,
      divider: !et,
      onSelect: () => ke("row"),
    },
    {
      label: I.c1 === I.c2 ? "Delete column" : "Delete columns",
      icon: ColumnDeleteIcon,
      onSelect: () => ke("col"),
    },
  ];
  const nt = () =>
    window.setTimeout(() =>
      l.current?.focus({
        preventScroll: true,
      }),
    );
  const it = useMn();
  const q = (e, t) => e >= I.r1 && e <= I.r2 && t >= I.c1 && t <= I.c2;
  const at = () => [
    {
      label: "Cut",
      icon: Scissor01Icon,
      keys: `${Q}X`,
      onSelect: () => Fn(Ae(true)),
    },
    {
      label: "Copy",
      icon: Copy01Icon,
      keys: `${Q}C`,
      onSelect: () => Fn(Ae(false)),
    },
    {
      label: "Paste",
      icon: ClipboardIcon,
      keys: `${Q}V`,
      onSelect: async () => {
        const e = await In();
        if (e === null && !D.current)
          return fe(`Press ${Q}V to paste – the browser keeps the clipboard to itself here`);
        je(e ?? D.current?.text ?? "");
      },
    },
    {
      label: "Insert",
      icon: PlusSignIcon,
      divider: true,
      submenu: [
        {
          label: "Row above",
          icon: InsertRowUpIcon,
          onSelect: () => H("row"),
        },
        {
          label: "Row below",
          icon: InsertRowDownIcon,
          onSelect: () => H("row", true),
        },
        {
          label: "Column left",
          icon: InsertColumnLeftIcon,
          divider: true,
          onSelect: () => H("col"),
        },
        {
          label: "Column right",
          icon: InsertColumnRightIcon,
          onSelect: () => H("col", true),
        },
      ],
    },
    {
      label: "Delete",
      icon: Delete02Icon,
      submenu: [
        {
          label: "Clear contents",
          icon: EraserIcon,
          keys: "⌫",
          onSelect: z,
        },
        {
          label: I.r1 === I.r2 ? "Delete row" : "Delete rows",
          icon: RowDeleteIcon,
          divider: true,
          onSelect: () => ke("row"),
        },
        {
          label: I.c1 === I.c2 ? "Delete column" : "Delete columns",
          icon: ColumnDeleteIcon,
          onSelect: () => ke("col"),
        },
      ],
    },
    {
      label: "Sort",
      icon: SortingAZ01Icon,
      submenu: [
        {
          label: `A to Z by ${$e}`,
          icon: SortingAZ01Icon,
          onSelect: () => Oe(1),
        },
        {
          label: `Z to A by ${$e}`,
          icon: SortingZA01Icon,
          onSelect: () => Oe(-1),
        },
      ],
    },
    {
      label: "Format",
      icon: TextFontIcon,
      submenu: [
        {
          label: "Bold",
          icon: TextBoldIcon,
          keys: `${Q}B`,
          checked: ae(g.r, g.c),
          onSelect: Ee,
        },
        ...Object.keys(sr).map((e, t) => ({
          label: sr[e].label,
          icon: sr[e].icon,
          checked: e === Ue,
          divider: t === 0,
          onSelect: () => De(e),
        })),
      ],
    },
  ];
  const ot = (e) =>
    e.map((e) => ({
      ...e,
      onSelect: () => {
        e.onSelect?.();
        return nt();
      },
    }));
  return (
    <div className="ui-asw-sh">
      <Tip label="Sheet" className="ui-asw-sh__tools">
        <span className="ui-asw-tb__group">
          <Tool icon={Undo02Icon} label="Undo" keys={`${Q}Z`} disabled={!h.current.past.length} onClick={me} />
          <Tool icon={Redo02Icon} label="Redo" keys={`${En}${Q}Z`} disabled={!h.current.future.length} onClick={he} />
        </span>
        <span className="ui-asw-tb__group">
          <Tool icon={TextBoldIcon} label="Bold" keys={`${Q}B`} pressed={ae(g.r, g.c)} onClick={Ee} />
          <ToolAnchor
            icon={sr[Ue].icon}
            label="Number format"
            text={width >= 400 ? sr[Ue].label : undefined}
            items={ot(
              Object.keys(sr).map((e) => ({
                label: sr[e].label,
                icon: sr[e].icon,
                checked: e === Ue,
                onSelect: () => De(e),
              })),
            )}
          />
        </span>
        <span className="ui-asw-tb__group">
          <Tool icon={SortingAZ01Icon} label={`Sort A to Z by ${$e}`} onClick={() => Oe(1)} />
          <Tool icon={SortingZA01Icon} label={`Sort Z to A by ${$e}`} onClick={() => Oe(-1)} />
        </span>
        <span className="ui-asw-tb__group">
          {et ? (
            <>
              <Tool icon={InsertRowUpIcon} label="Insert row above" onClick={() => H("row")} />
              <Tool icon={InsertColumnLeftIcon} label="Insert column left" onClick={() => H("col")} />
              <ToolAnchor icon={Delete02Icon} label="Delete" items={ot(tt.slice(2))} align="end" />
            </>
          ) : (
            <ToolAnchor icon={GridTableIcon} label="Rows and columns" items={ot(tt)} align="end" />
          )}
        </span>
      </Tip>
      <div className="ui-asw-sh__bar">
        <input
          className="ui-asw-sh__ref ui-asw-num"
          aria-label="Cell reference – type one to go there"
          value={x ?? He}
          spellCheck={false}
          onFocus={(e) => {
            S(He);
            e.currentTarget.select();
          }}
          onChange={(e) => S(e.target.value)}
          onBlur={() => S(null)}
          onKeyDown={(e) => {
            if (
              (e.stopPropagation(), e.key === "Escape" && (e.preventDefault(), l.current?.focus()), e.key !== "Enter")
            )
              return;
            e.preventDefault();
            const t = /^\s*([A-Za-z]{1,3})(\d+)(?::([A-Za-z]{1,3})(\d+))?\s*$/.exec(x ?? "");
            if (!t) return fe("Not a cell reference");
            const n = t[2] - 1;
            const r = Yn(t[1]);
            _({
              r: Z(n, 0, A - 1),
              c: Z(r, 0, j - 1),
              r2: Z(t[4] ? t[4] - 1 : n, 0, A - 1),
              c2: Z(t[3] ? Yn(t[3]) : r, 0, j - 1),
            });
            l.current?.focus();
          }}
        />
        <span className="ui-asw-sh__fx" aria-hidden="true">
          fx
        </span>
        <input
          ref={f}
          className="ui-asw-sh__formula"
          aria-label={`Contents of ${Xn(g.r, g.c)}`}
          value={v ? v.text : M(g.r, g.c)}
          spellCheck={false}
          onFocus={() =>
            !b.current &&
            y({
              r: g.r,
              c: g.c,
              text: M(g.r, g.c),
              mode: "edit",
              from: "bar",
            })
          }
          onChange={(e) =>
            y((t) => ({
              ...(t ?? {
                r: g.r,
                c: g.c,
                mode: "edit",
              }),
              from: "bar",
              text: e.target.value,
            }))
          }
          onKeyDown={we}
          onBlur={() => Se(0, 0, false)}
        />
      </div>
      <div ref={u} className="ui-asw-sh__wrap">
        <table
          ref={l}
          className="ui-asw-sh__grid"
          role="grid"
          tabIndex={0}
          aria-label={`${name}, sheet`}
          aria-multiselectable="true"
          aria-rowcount={A + 1}
          aria-colcount={j + 1}
          aria-activedescendant={F(g.r, g.c)}
          style={{
            width: `max(100%, ${Ge}px)`,
          }}
          onKeyDown={Re}
          onContextMenu={(e) => {
            if (!e.target.closest("input")) {
              e.preventDefault();
              Se(0, 0, false);
              l.current?.focus({
                preventScroll: true,
              });
              it.open(e.clientX, e.clientY, "cells", l.current);
            }
          }}
          onCopy={(e) => {
            if (e.target === l.current) {
              e.preventDefault();
              O.current = true;
              try {
                e.clipboardData.setData("text/plain", D.current?.text ?? Ae(false));
              } catch {}
            }
          }}
          onCut={(e) => {
            if (e.target === l.current) {
              e.preventDefault();
              O.current = true;
              try {
                e.clipboardData.setData("text/plain", D.current?.text ?? Ae(true));
              } catch {}
            }
          }}
          onPaste={(e) => {
            if (e.target !== l.current) return;
            e.preventDefault();
            O.current = true;
            let t = "";
            try {
              t = e.clipboardData.getData("text/plain");
            } catch {
              t = D.current?.text ?? "";
            }
            je(t || D.current?.text || "");
          }}
        >
          <colgroup>
            <col
              style={{
                width: Kn,
              }}
            />
            {Array.from(
              {
                length: j,
              },
              (e, t) => (
                <col
                  key={t}
                  style={{
                    width: ce(t),
                  }}
                />
              ),
            )}
            <col />
          </colgroup>
          <thead>
            <tr role="row" aria-rowindex={1}>
              <th
                className="ui-asw-sh__corner"
                role="columnheader"
                aria-label="Select all"
                onPointerDown={(e) => {
                  if (e.button === 0) {
                    Se(0, 0, false);
                    _({
                      r: 0,
                      c: 0,
                      r2: A - 1,
                      c2: j - 1,
                    });
                  }
                }}
              />
              {Array.from(
                {
                  length: j,
                },
                (e, t) => (
                  <th
                    key={t}
                    className="ui-asw-sh__col"
                    role="columnheader"
                    aria-label={`Column ${Jn(t)}`}
                    data-on={(t >= I.c1 && t <= I.c2) || undefined}
                    onPointerDown={(e) => ze(t, e)}
                    onContextMenu={() =>
                      !q(0, t) || I.r1 !== 0 || I.r2 !== A - 1
                        ? _({
                            r: 0,
                            c: t,
                            r2: A - 1,
                            c2: t,
                          })
                        : undefined
                    }
                    onPointerEnter={() =>
                      E.current === "cols" &&
                      _((e) => ({
                        ...e,
                        c2: t,
                      }))
                    }
                  >
                    {Jn(t)}
                    <span
                      className="ui-asw-sh__resize"
                      aria-hidden="true"
                      onPointerDown={Ie(t)}
                      onDoubleClick={() => Le(t)}
                    />
                  </th>
                ),
              )}
              <th className="ui-asw-sh__pad" aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {Array.from(
              {
                length: A,
              },
              (e, t) => (
                <tr key={t} role="row" aria-rowindex={t + 2}>
                  <th
                    className="ui-asw-sh__row ui-asw-num"
                    role="rowheader"
                    aria-label={`Row ${t + 1}`}
                    data-on={(t >= I.r1 && t <= I.r2) || undefined}
                    onPointerDown={(e) => Be(t, e)}
                    onContextMenu={() =>
                      !q(t, 0) || I.c1 !== 0 || I.c2 !== j - 1
                        ? _({
                            r: t,
                            c: 0,
                            r2: t,
                            c2: j - 1,
                          })
                        : undefined
                    }
                    onPointerEnter={() =>
                      E.current === "rows" &&
                      _((e) => ({
                        ...e,
                        r2: t,
                      }))
                    }
                  >
                    {t + 1}
                  </th>
                  {Array.from(
                    {
                      length: j,
                    },
                    (e, n) => {
                      const r = oe(t, n);
                      const i = lr(M(t, n), r, N(t, n)?.format);
                      const a = t >= I.r1 && t <= I.r2 && n >= I.c1 && n <= I.c2;
                      const o = v && v.r === t && v.c === n;
                      return (
                        <td
                          key={n}
                          id={F(t, n)}
                          role="gridcell"
                          className="ui-asw-sh__cell"
                          aria-selected={a}
                          aria-label={`${i || "Empty"}, ${Xn(t, n)}`}
                          data-num={typeof r == "number" || undefined}
                          data-err={Qn(r) || undefined}
                          data-bold={ae(t, n) || undefined}
                          data-sel={(a && G && (t !== g.r || n !== g.c)) || undefined}
                          onPointerDown={(e) => W(t, n, e)}
                          onContextMenu={() =>
                            !q(t, n) &&
                            _({
                              r: t,
                              c: n,
                              r2: t,
                              c2: n,
                            })
                          }
                          onPointerEnter={() => {
                            if (E.current === "cells") {
                              _e(t, n);
                            } else {
                              if (E.current === "fill") {
                                w({
                                  r: t,
                                  c: n,
                                });
                              }
                            }
                          }}
                          onDoubleClick={() => {
                            _({
                              r: t,
                              c: n,
                              r2: t,
                              c2: n,
                            });
                            y({
                              r: t,
                              c: n,
                              text: M(t, n),
                              mode: "edit",
                              from: "cell",
                            });
                          }}
                        >
                          {o && v.from === "cell" ? (
                            <input
                              ref={d}
                              className="ui-asw-sh__input"
                              aria-label={`Edit ${Xn(t, n)}`}
                              value={v.text}
                              spellCheck={false}
                              style={{
                                minWidth: ce(n),
                              }}
                              size={Math.max(1, v.text.length + 2)}
                              onChange={(e) =>
                                y(
                                  (t) =>
                                    t && {
                                      ...t,
                                      text: e.target.value,
                                    },
                                )
                              }
                              onKeyDown={we}
                              onBlur={(e) => {
                                if (e.relatedTarget === f.current) {
                                  y(
                                    (e) =>
                                      e && {
                                        ...e,
                                        from: "bar",
                                      },
                                  );
                                } else {
                                  Se(0, 0, false);
                                }
                              }}
                            />
                          ) : o ? (
                            v.text
                          ) : (
                            i
                          )}
                        </td>
                      );
                    },
                  )}
                  <td className="ui-asw-sh__pad" aria-hidden="true" />
                </tr>
              ),
            )}
          </tbody>
        </table>
        {G && <div className="ui-asw-sh__ring ui-asw-sh__ring--cell" style={Ye?.cell} aria-hidden="true" />}
        <div className="ui-asw-sh__ring" data-range={G || undefined} style={Ze} aria-hidden="true">
          <span
            className="ui-asw-sh__handle"
            onPointerDown={(e) => {
              if (e.button === 0) {
                e.preventDefault();
                e.stopPropagation();
                Se(0, 0, false);
                E.current = "fill";
                l.current?.focus({
                  preventScroll: true,
                });
              }
            }}
          />
        </div>
        {K && <div className="ui-asw-sh__fill" style={K} aria-hidden="true" />}
      </div>
      {it.render(() => ({
        label: `${He}`,
        items: at(),
      }))}
      <div className="ui-asw-sh__status ui-asw-num" aria-hidden={!Ve || undefined}>
        {Ve && (
          <>
            <span>
              {"Sum "}
              <b>{cr.format(Ve.sum)}</b>
            </span>
            <span>
              {"Average "}
              <b>{cr.format(Ve.avg)}</b>
            </span>
            <span>
              {"Count "}
              <b>{mn.format(Ve.n)}</b>
            </span>
          </>
        )}
      </div>
      <span className="ui-asw-sr" role="status" aria-live="polite">
        {k}
      </span>
    </div>
  );
}
const wr = (e) =>
  typeof e == "string"
    ? {
        name: e,
      }
    : e;
const Tr = (e) => (e.includes(".") ? e.slice(e.lastIndexOf(".") + 1).toLowerCase() : "");
const Er = {
  md: "Markdown",
  csv: "CSV",
  tsv: "TSV",
  xlsx: "Spreadsheet",
  json: "JSON",
  yaml: "YAML",
  yml: "YAML",
  env: "Environment",
  png: "PNG image",
  jpg: "JPEG image",
  svg: "SVG image",
  pdf: "PDF",
  ts: "TypeScript",
  js: "JavaScript",
  txt: "Plain text",
};
const Dr = (e) => e.kind === "Folder" || !!e.files || !Tr(e.name);
const Or = (e) => e.kind ?? (Dr(e) ? "Folder" : (Er[Tr(e.name)] ?? `${Tr(e.name).toUpperCase()} file`));
const kr = (e) =>
  typeof e == "number"
    ? e
    : typeof e == "string"
      ? (tr(e) ?? 0) *
        ({
          k: 1e3,
          m: 1e6,
          g: 1e9,
        }[/([kmg])b/i.exec(e)?.[1].toLowerCase() ?? ""] ?? 1)
      : -1;
const Ar = (e, t) => {
  if (Dr(e)) return t === undefined ? "--" : t === 1 ? "1 item" : `${mn.format(t)} items`;
  if (typeof e.size == "string") return e.size;
  if (typeof e.size != "number") return "--";
  if (e.size < 1e3) return `${e.size} bytes`;
  const [n, r] = e.size < 1e6 ? [e.size / 1e3, "KB"] : e.size < 1e9 ? [e.size / 1e6, "MB"] : [e.size / 1e9, "GB"];
  return `${n < 10 ? n.toFixed(1).replace(/\.0$/, "") : Math.round(n)} ${r}`;
};
const jr = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const Mr = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
});
const Nr = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const Pr = (e, t, n = false) => {
  if (e === undefined) return "--";
  const r = new Date(e);
  if (Number.isNaN(+r)) return String(e);
  const i = (e) => new Date(e.getFullYear(), e.getMonth(), e.getDate()).getTime();
  const a = Math.round((i(new Date(t)) - i(r)) / 864e5);
  return a === 0
    ? n
      ? jr.format(r)
      : `Today, ${jr.format(r)}`
    : a === 1
      ? n
        ? "Yesterday"
        : `Yesterday, ${jr.format(r)}`
      : r.getFullYear() === new Date(t).getFullYear()
        ? Mr.format(r)
        : Nr.format(r);
};
const Fr = [
  {
    key: "name",
    label: "Name",
    icon: TextFontIcon,
  },
  {
    key: "kind",
    label: "Kind",
    icon: File01Icon,
  },
  {
    key: "size",
    label: "Size",
    icon: HardDriveIcon,
  },
  {
    key: "modified",
    label: "Date modified",
    icon: Calendar03Icon,
  },
];
function FdSort({ name, entries, lookup, width, memo, onMemo, onOpen, onSeed, onChange }) {
  const f = useId().replace(/:/g, "");
  const p = useRef(null);
  const m = useRef(null);
  const [h, g] = useState(memo?.path ?? []);
  const [_, v] = useState({
    back: [],
    fwd: [],
  });
  const [b, x] = useState(memo?.view ?? "list");
  const [S, C] = useState(
    memo?.sort ?? {
      key: "name",
      dir: 1,
    },
  );
  const [w, ne] = useState("");
  const [T, E] = useState([]);
  const [D, O] = useState(null);
  const k = useRef(null);
  const [re, A] = useState(false);
  const [j, N] = useState(null);
  const [ae, oe] = useState("");
  const se = useRef({
    text: "",
    at: 0,
  });
  const ce = Date.now();
  const P = useRef({
    path: h,
    view: b,
    sort: S,
  });
  P.current = {
    path: h,
    view: b,
    sort: S,
  };
  const F = useRef(onMemo);
  F.current = onMemo;
  useEffect(() => () => F.current(P.current), []);
  const I = (e) => (e.files ?? lookup(e.name)?.files)?.map(wr);
  const le = (e) => {
    let n = entries.map(wr);
    for (const t of e) {
      const e = n.find((e) => e.name === t);
      const r = e && I(e);
      if (!r) return null;
      n = r;
    }
    return n;
  };
  const ue = le(h) ?? entries.map(wr);
  const de = (() => {
    const e = w.trim().toLowerCase();
    const t = e ? ue.filter((t) => t.name.toLowerCase().includes(e)) : [...ue];
    const n = (e, t) => {
      const n = e.name.localeCompare(t.name, "en", {
        numeric: true,
        sensitivity: "base",
      });
      return S.key === "kind"
        ? Or(e).localeCompare(Or(t)) || n
        : S.key === "size"
          ? kr(e.size) - kr(t.size) || n
          : (S.key === "modified" &&
              (new Date(e.modified ?? 0).getTime() || 0) - (new Date(t.modified ?? 0).getTime() || 0)) ||
            n;
    };
    return t.sort((e, t) => Number(Dr(t)) - Number(Dr(e)) || n(e, t) * S.dir);
  })();
  const L = de.map((e) => e.name);
  const R = de.find((e) => e.name === D) ?? null;
  const me = (e) => `${f}-${L.indexOf(e)}`;
  const he = (e) => {
    oe("");
    window.setTimeout(() => oe(e), 30);
  };
  const ge = (t, n = "push", r) => {
    if (!le(t)) return;
    v((e) =>
      n === "push"
        ? {
            back: [...e.back, h],
            fwd: [],
          }
        : n === "back"
          ? {
              back: e.back.slice(0, -1),
              fwd: [...e.fwd, h],
            }
          : {
              back: [...e.back, h],
              fwd: e.fwd.slice(0, -1),
            },
    );
    g(t);
    ne("");
    A(false);
    E(r ? [r] : []);
    O(r ?? null);
    k.current = r ?? null;
    const i = le(t).length;
    he(`${t.at(-1) ?? name}, ${i === 1 ? "1 item" : `${i} items`}`);
  };
  const _e = () =>
    _.back.length &&
    ge(
      _.back[_.back.length - 1],
      "back",
      h.length > _.back[_.back.length - 1].length ? h[_.back[_.back.length - 1].length] : undefined,
    );
  const ve = () => _.fwd.length && ge(_.fwd[_.fwd.length - 1], "fwd");
  const ye = () => h.length && ge(h.slice(0, -1), "push", h[h.length - 1]);
  const be = (e) => (Dr(e) ? (I(e) ? ge([...h, e.name]) : he(`${e.name} is empty`)) : onOpen(e.name));
  const xe = (e) => {
    if (Dr(e)) {
      const t = I(e) ?? [];
      onSeed(e.name, {
        updated: t.length === 1 ? "1 item" : `${t.length} items`,
        files: t,
      });
    }
    onOpen(e.name);
  };
  const Ce = (e, n) => {
    const r = (t, n) =>
      n.length
        ? t.map((e) =>
            e.name === n[0]
              ? {
                  ...e,
                  files: r(I(e) ?? [], n.slice(1)),
                }
              : e,
          )
        : e(t);
    onChange(r(entries.map(wr), h));
    he(n);
  };
  const z = (e) => {
    const t = new Set(ue.map((e) => e.name.toLowerCase()));
    if (!t.has(e.toLowerCase())) return e;
    const n = e.lastIndexOf(".") > 0 ? e.lastIndexOf(".") : e.length;
    for (let r = 2; ; r++) {
      const i = `${e.slice(0, n)} ${r}${e.slice(n)}`;
      if (!t.has(i.toLowerCase())) return i;
    }
  };
  const B = () => (T.length ? T : D ? [D] : []);
  const Te = useRef(null);
  const Ee = (e, t) => {
    if (Te.current !== e) return;
    Te.current = null;
    N(null);
    const r = t.trim();
    if (
      (window.setTimeout(() =>
        p.current?.focus({
          preventScroll: true,
        }),
      ),
      !r || r === e)
    )
      return;
    if (ue.some((t) => t.name.toLowerCase() === r.toLowerCase() && t.name !== e)) return he(`“${r}” is already taken`);
    const i = lookup(e);
    if (i) {
      onSeed(r, i);
    }
    Ce(
      (t) =>
        t.map((t) =>
          t.name === e
            ? {
                ...t,
                name: r,
                modified: Date.now(),
              }
            : t,
        ),
      `Renamed to ${r}`,
    );
    E([r]);
    O(r);
    k.current = r;
  };
  const V = () => {
    const e = B();
    if (!e.length) return;
    const t = [];
    Ce(
      (r) => {
        const i = [...r];
        for (const a of e) {
          const e = r.find((e) => e.name === a);
          if (!e) continue;
          const o = a.lastIndexOf(".") > 0 && !Dr(e) ? a.lastIndexOf(".") : a.length;
          const c = z(`${a.slice(0, o)} copy${a.slice(o)}`);
          const l = lookup(a);
          if (l) {
            onSeed(c, l);
          }
          i.push({
            ...e,
            name: c,
            modified: Date.now(),
          });
          t.push(c);
        }
        return i;
      },
      e.length === 1 ? `Duplicated ${e[0]}` : `Duplicated ${e.length} items`,
    );
    E(t);
    O(t[t.length - 1] ?? null);
  };
  const H = () => {
    const e = B();
    if (!e.length) return;
    const t = L.indexOf(e[0]);
    const n = L.filter((t) => !e.includes(t));
    Ce(
      (t) => t.filter((t) => !e.includes(t.name)),
      e.length === 1 ? `Moved ${e[0]} to the trash` : `Moved ${e.length} items to the trash`,
    );
    const r = n[Math.min(t, n.length - 1)] ?? null;
    E(r ? [r] : []);
    O(r);
    A(false);
  };
  const ke = () => {
    const e = z("untitled folder");
    Ce(
      (t) => [
        ...t,
        {
          name: e,
          kind: "Folder",
          files: [],
          modified: Date.now(),
        },
      ],
      `New folder ${e}`,
    );
    ne("");
    E([e]);
    O(e);
    k.current = e;
    N(e);
  };
  const Ae = () => {
    const e = B();
    if (e.length) {
      Fn(e.join("\n"));
      he(e.length === 1 ? `Copied “${e[0]}”` : `Copied ${e.length} names`);
    }
  };
  const je = (e, t) => {
    if (t.metaKey || t.ctrlKey) {
      E((t) => (t.includes(e) ? t.filter((t) => t !== e) : [...t, e]));
      k.current = e;
    } else if (t.shiftKey && k.current && L.includes(k.current)) {
      const t = L.indexOf(k.current);
      const n = L.indexOf(e);
      E(L.slice(Math.min(t, n), Math.max(t, n) + 1));
    } else {
      E([e]);
      k.current = e;
    }
    O(e);
  };
  const Me = (e, t) => {
    if (!L.length) return;
    const n = D ? L.indexOf(D) : -1;
    const r = L[Z(n < 0 ? (e > 0 ? 0 : L.length - 1) : n + e, 0, L.length - 1)];
    je(r, {
      shiftKey: t,
    });
    if (!t) {
      k.current = r;
    }
  };
  const Ne = () => {
    const e = [...(p.current?.children ?? [])];
    const t = e[0]?.offsetTop;
    const n = e.findIndex((e) => e.offsetTop !== t);
    return n < 0 ? e.length || 1 : n;
  };
  useEffect(() => {
    if (D) {
      document.getElementById(me(D))?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [D]);
  useEffect(() => {
    if (!re) return;
    const e = (e) => {
      const t = e.target;
      if (!t.closest(".ui-asw-ql") && !t.closest(`#${CSS.escape(f)}-list`)) {
        A(false);
      }
    };
    document.addEventListener("pointerdown", e);
    return () => document.removeEventListener("pointerdown", e);
  }, [re, f]);
  const Pe = (e) => {
    if (e.target.closest("input")) return;
    const t = e.metaKey || e.ctrlKey;
    const n = e.key;
    if (jn(e)) {
      e.preventDefault();
      const t = D ? document.getElementById(me(D)) : null;
      return G.openOn(t ?? p.current, t ? "item" : "space", p.current);
    }
    if (n === "F2" && R) {
      e.preventDefault();
      return N(R.name);
    }
    if (t && !e.shiftKey && n.toLowerCase() === "d") {
      e.preventDefault();
      return V();
    }
    if (t && n === "Backspace") {
      e.preventDefault();
      return H();
    }
    if (t && !e.shiftKey && n.toLowerCase() === "c") {
      e.preventDefault();
      return Ae();
    }
    if (t && e.shiftKey && n.toLowerCase() === "n") {
      e.preventDefault();
      return ke();
    }
    if (t && (n === "1" || n === "2")) {
      e.preventDefault();
      return x(n === "1" ? "list" : "icons");
    }
    if (n === " ") {
      e.preventDefault();
      return R ? (A((e) => !e), he(re ? "Quick Look closed" : `Quick Look: ${R.name}`)) : undefined;
    }
    if (n === "Escape" && re) {
      e.preventDefault();
      e.stopPropagation();
      A(false);
      return he("Quick Look closed");
    }
    if (n === "Enter" || (t && n === "ArrowDown") || (t && n.toLowerCase() === "o")) {
      e.preventDefault();
      if (R) {
        be(R);
      }
      return;
    }
    if (t && n === "ArrowUp") {
      e.preventDefault();
      return ye();
    }
    if (t && (n === "[" || n === "]")) {
      e.preventDefault();
      return n === "[" ? _e() : ve();
    }
    if (t && n.toLowerCase() === "a") {
      e.preventDefault();
      E(L);
      return he(`${L.length} selected`);
    }
    if (t && n.toLowerCase() === "f") {
      e.preventDefault();
      return m.current?.focus();
    }
    const r = b === "icons";
    const i = {
      ArrowDown: r ? Ne() : 1,
      ArrowUp: r ? -Ne() : -1,
      ...(r
        ? {
            ArrowRight: 1,
            ArrowLeft: -1,
          }
        : {}),
    }[n];
    if (i) {
      e.preventDefault();
      return Me(i, e.shiftKey);
    }
    if (n === "Home" || n === "End") {
      e.preventDefault();
      return Me(n === "Home" ? -L.length : L.length, e.shiftKey);
    }
    if (n.length === 1 && !t && !e.altKey && n !== " ") {
      const e = Date.now() - se.current.at > 700 ? n : se.current.text + n;
      se.current = {
        text: e,
        at: Date.now(),
      };
      const t = L.find((t) => t.toLowerCase().startsWith(e.toLowerCase()));
      if (t) {
        je(t, {});
      }
    }
  };
  const U = width >= 260;
  const Fe = width < 420;
  const Le = [
    ...Fr.map((e) => ({
      label: e.label,
      icon: e.icon,
      checked: S.key === e.key,
      onSelect: () =>
        C((t) => ({
          ...t,
          key: e.key,
        })),
    })),
    {
      label: "Ascending",
      icon: SortByUp01Icon,
      checked: S.dir === 1,
      divider: true,
      onSelect: () =>
        C((e) => ({
          ...e,
          dir: 1,
        })),
    },
    {
      label: "Descending",
      icon: SortByDown01Icon,
      checked: S.dir === -1,
      onSelect: () =>
        C((e) => ({
          ...e,
          dir: -1,
        })),
    },
  ];
  const Re = (e, t) => (
    <button
      type="button"
      className="ui-asw-fd__sort"
      data-on={S.key === e || undefined}
      aria-label={`${t}${S.key === e ? `, sorted ${S.dir === 1 ? "ascending" : "descending"}` : ""} – sort by ${t.toLowerCase()}`}
      onClick={() =>
        C((t) =>
          t.key === e
            ? {
                key: e,
                dir: t.dir === 1 ? -1 : 1,
              }
            : {
                key: e,
                dir: 1,
              },
        )
      }
    >
      {t}
      {S.key === e && <Icon icon={S.dir === 1 ? ArrowUp01Icon : ArrowDown01Icon} size={12} />}
    </button>
  );
  const W = [name, ...h];
  const ze = de.length;
  const G = useMn();
  const Ve = Le.map((e) => ({
    label: e.label,
    icon: e.icon,
    checked: e.checked,
    divider: e.divider,
    onSelect: e.onSelect,
  }));
  return (
    <div className="ui-asw-fd">
      <Tip label="Folder" className="ui-asw-fd__tools">
        <span className="ui-asw-tb__group">
          <Tool icon={ArrowLeft01Icon} label="Back" keys={`${Q}[`} disabled={!_.back.length} onClick={_e} />
          <Tool icon={ArrowRight01Icon} label="Forward" keys={`${Q}]`} disabled={!_.fwd.length} onClick={ve} />
        </span>
        <span className="ui-asw-fd__crumbs">
          {W.map((e, t) => (
            <Fragment key={`${t}-${e}`}>
              {t > 0 && (
                <span className="ui-asw-fd__sep" aria-hidden="true">
                  <Icon icon={ArrowRight01Icon} size={12} />
                </span>
              )}
              <button
                type="button"
                className="ui-asw-fd__crumb"
                data-tool={true}
                data-tip={t === W.length - 1 ? undefined : `Go to ${e}`}
                aria-current={t === W.length - 1 ? "location" : undefined}
                title={e}
                onMouseDown={Dn}
                onClick={() => t < W.length - 1 && ge(h.slice(0, t), "push", h[t])}
              >
                {e}
              </button>
            </Fragment>
          ))}
        </span>
        <span className="ui-asw-tb__group">
          <Tool icon={ListViewIcon} label="As list" pressed={b === "list"} onClick={() => x("list")} />
          <Tool icon={GridViewIcon} label="As icons" pressed={b === "icons"} onClick={() => x("icons")} />
          <ToolAnchor icon={Sorting05Icon} label="Sort by" items={Le} align="end" />
        </span>
      </Tip>
      <label className="ui-asw-fd__search">
        <Icon icon={Search01Icon} size={14} />
        <input
          ref={m}
          type="search"
          value={w}
          placeholder={`Search ${W[W.length - 1]}`}
          aria-label={`Search ${W[W.length - 1]}`}
          aria-controls={`${f}-list`}
          spellCheck={false}
          onChange={(e) => ne(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && w) {
              e.preventDefault();
              e.stopPropagation();
              ne("");
            } else {
              if (e.key === "ArrowDown" || e.key === "Enter") {
                e.preventDefault();
                if (!D && L[0]) {
                  je(L[0], {});
                }
                p.current?.focus();
              }
            }
          }}
        />
      </label>
      {b === "list" && (
        <div className="ui-asw-fd__head" data-date={U || undefined}>
          {Re("name", "Name")}
          {Re("size", "Size")}
          {U && Re("modified", "Modified")}
        </div>
      )}
      <div
        className="ui-asw-fd__body"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) {
            E([]);
            O(null);
          }
        }}
        onContextMenu={(e) => {
          if (e.target.closest("input") || (e.preventDefault(), e.target.closest(".ui-asw-ql"))) return;
          const t = e.target.closest("[role='option']");
          const n = t ? L[Number(t.id.split("-").pop())] : undefined;
          if (n && !T.includes(n)) {
            E([n]);
            k.current = n;
          }
          if (n) {
            O(n);
          } else {
            E([]);
            O(null);
          }
          p.current?.focus({
            preventScroll: true,
          });
          G.open(e.clientX, e.clientY, n ? "item" : "space", p.current);
        }}
      >
        <div
          ref={p}
          id={`${f}-list`}
          className={b === "list" ? "ui-asw-fd__list" : "ui-asw-fd__grid"}
          role="listbox"
          tabIndex={0}
          aria-label={`${W[W.length - 1]}, ${ze === 1 ? "1 item" : `${ze} items`}`}
          aria-multiselectable="true"
          aria-orientation={b === "icons" ? "horizontal" : "vertical"}
          aria-activedescendant={D && L.includes(D) ? me(D) : undefined}
          onKeyDown={Pe}
          onFocus={() => !D && L[0] && O(L[0])}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              E([]);
              O(null);
            }
          }}
        >
          {de.map((e) => {
            const t = Dr(e);
            const n = t ? I(e) : undefined;
            return (
              <div
                key={e.name}
                id={me(e.name)}
                role="option"
                aria-selected={T.includes(e.name)}
                aria-label={`${e.name}, ${Or(e)}${t ? "" : `, ${Ar(e)}`}`}
                className={b === "list" ? "ui-asw-fd__row" : "ui-asw-fd__tile"}
                data-cur={D === e.name || undefined}
                data-date={U || undefined}
                onPointerDown={(t) => {
                  if (t.button === 0) {
                    je(e.name, t);
                  }
                }}
                onDoubleClick={() => be(e)}
              >
                <span className="ui-asw-fd__name">
                  {fileGlyph(t ? "" : e.name)}
                  {j === e.name ? (
                    <input
                      className="ui-asw-fd__rename"
                      defaultValue={e.name}
                      aria-label={`Rename ${e.name}`}
                      spellCheck={false}
                      autoFocus={true}
                      onFocus={(n) =>
                        (Te.current = e.name) &&
                        n.currentTarget.setSelectionRange(
                          0,
                          t || e.name.lastIndexOf(".") <= 0 ? e.name.length : e.name.lastIndexOf("."),
                        )
                      }
                      onPointerDown={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onKeyDown={(t) => {
                        t.stopPropagation();
                        if (t.key === "Enter") {
                          t.preventDefault();
                          Ee(e.name, t.currentTarget.value);
                        } else {
                          if (t.key === "Escape") {
                            t.preventDefault();
                            Te.current = null;
                            N(null);
                            p.current?.focus({
                              preventScroll: true,
                            });
                          }
                        }
                      }}
                      onBlur={(t) => j === e.name && Ee(e.name, t.currentTarget.value)}
                    />
                  ) : (
                    <span dir="auto" title={e.name}>
                      {e.name}
                    </span>
                  )}
                </span>
                {b === "list" && <span className="ui-asw-fd__meta">{Ar(e, n?.length)}</span>}
                {b === "list" && U && <span className="ui-asw-fd__meta">{Pr(e.modified, ce, Fe)}</span>}
              </div>
            );
          })}
        </div>
        {G.render((e) => {
          const t = B();
          const n = t.length === 1 ? de.find((e) => e.name === t[0]) : undefined;
          return e === "item" && t.length
            ? {
                label: n?.name ?? `${t.length} items`,
                items: [
                  {
                    label: "Open",
                    icon: FolderOpenIcon_t,
                    keys: "↵",
                    disabled: !n,
                    onSelect: () => n && be(n),
                  },
                  {
                    label: "Open in new tab",
                    icon: ArrowUpRight01Icon,
                    disabled: !n,
                    onSelect: () => n && xe(n),
                  },
                  {
                    label: "Quick Look",
                    icon: ViewIcon,
                    keys: "Space",
                    disabled: !n,
                    onSelect: () => n && (O(n.name), A(true)),
                  },
                  {
                    label: t.length === 1 ? "Copy name" : "Copy names",
                    icon: Copy01Icon,
                    keys: `${Q}C`,
                    divider: true,
                    onSelect: Ae,
                  },
                  {
                    label: "Rename",
                    icon: PencilEdit01Icon,
                    keys: "F2",
                    disabled: !n,
                    onSelect: () => n && N(n.name),
                  },
                  {
                    label: "Duplicate",
                    icon: Copy02Icon,
                    keys: `${Q}D`,
                    onSelect: V,
                  },
                  {
                    label: "Move to trash",
                    icon: Delete02Icon,
                    keys: `${Q}⌫`,
                    danger: true,
                    divider: true,
                    onSelect: H,
                  },
                ],
              }
            : {
                label: W[W.length - 1],
                items: [
                  {
                    label: "New folder",
                    icon: glyphDe,
                    keys: `${En}${Q}N`,
                    onSelect: ke,
                  },
                  {
                    label: "View as list",
                    icon: ListViewIcon,
                    keys: `${Q}1`,
                    checked: b === "list",
                    divider: true,
                    onSelect: () => x("list"),
                  },
                  {
                    label: "View as icons",
                    icon: GridViewIcon,
                    keys: `${Q}2`,
                    checked: b === "icons",
                    onSelect: () => x("icons"),
                  },
                  {
                    label: "Sort by",
                    icon: Sorting05Icon,
                    submenu: Ve,
                  },
                  {
                    label: "Select all",
                    icon: CursorTextIcon,
                    keys: `${Q}A`,
                    divider: true,
                    disabled: !L.length,
                    onSelect: () => {
                      E(L);
                      return he(`${L.length} selected`);
                    },
                  },
                ],
              };
        })}
        {ze === 0 && (
          <p className="ui-asw-fd__empty">
            {w ? `Nothing in ${W[W.length - 1]} matches “${w}”` : "This folder is empty"}
          </p>
        )}
        {re && R && (
          <Ql
            entry={R}
            artifact={Dr(R) ? undefined : lookup(R.name)}
            inside={Dr(R) ? I(R) : undefined}
            onClose={() => {
              A(false);
              p.current?.focus();
            }}
          />
        )}
      </div>
      <p className="ui-asw-fd__foot ui-asw-num">
        {ze === 1 ? "1 item" : `${mn.format(ze)} items`}
        {T.length > 0 && `, ${mn.format(T.length)} selected`}
      </p>
      <span className="ui-asw-sr" role="status" aria-live="polite">
        {ae}
      </span>
    </div>
  );
}
function Ql({ entry, artifact, inside, onClose }) {
  const i = artifact;
  const a = i?.table;
  const o = useMemo(() => (a ? or((e, t) => a[e]?.[t] ?? "") : null), [a]);
  return (
    <div className="ui-asw-ql" role="dialog" aria-label={`Quick Look: ${entry.name}`}>
      <header className="ui-asw-ql__head">
        <span className="ui-asw-art__glyph" aria-hidden="true">
          {fileGlyph(Dr(entry) ? "" : entry.name)}
        </span>
        <span className="ui-asw-art__title">
          <b dir="auto" title={entry.name}>
            {entry.name}
          </b>
          <span>
            {Or(entry)}
            <i aria-hidden="true">{" · "}</i>
            {Ar(entry, inside?.length)}
          </span>
        </span>
        <button type="button" className="ui-asw-ql__close" aria-label="Close Quick Look" onClick={onClose}>
          <Icon icon={SidebarLeftIcon_r} size={12} stroke={2.2} />
        </button>
      </header>
      <div className="ui-asw-ql__body">
        {inside ? (
          <ul className="ui-asw-art__files">
            {inside.map((e) => (
              <li key={e.name}>
                {fileGlyph(Dr(e) ? "" : e.name)}
                <span dir="auto">{e.name}</span>
              </li>
            ))}
          </ul>
        ) : i?.preview ? (
          i.preview
        ) : i?.doc ? (
          <div
            className="ui-asw-doc ui-asw-doc--still"
            dangerouslySetInnerHTML={{
              __html: Vn(i.doc),
            }}
          />
        ) : a && o ? (
          <div className="ui-asw-ql__sheet">
            <table>
              <tbody>
                {a.slice(0, 8).map((e, t) => (
                  <tr key={t} data-head={t === 0 || undefined}>
                    {e.slice(0, 6).map((e, n) => (
                      <td key={n} data-num={typeof o(t, n) == "number" || undefined}>
                        {lr(e, o(t, n), i.sheet?.styles?.[`${t}:${n}`]?.format)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : i?.code ? (
          <pre className="ui-asw-art__code">{i.code}</pre>
        ) : i?.image ? (
          <Wireframe blocks={i.image} />
        ) : (
          <p className="ui-asw-ql__none">No preview</p>
        )}
      </div>
    </div>
  );
}
const Rr = [
  {
    id: "terminal",
    label: "Terminal",
    icon: CommandLineIcon,
    shortcut: "⌃`",
  },
  {
    id: "browser",
    label: "Browser",
    icon: Globe02Icon,
    shortcut: "⌘⇧B",
  },
  {
    id: "notes",
    label: "Notes",
    icon: NoteEditIcon,
    shortcut: "⌘⇧N",
  },
];
const zr = [
  {
    id: "geo",
    title: "GEO: Generative Engine Optimization",
    source: "arxiv.org",
    mark: "A",
  },
  {
    id: "tokens",
    title: "Design tokens – naming guide",
    source: "notion.so",
    mark: "N",
  },
  {
    id: "q3",
    title: "Q3 launch checklist",
    source: "linear.app",
    mark: "L",
  },
];
const sampleArtifacts = {
  "q3-launch-checklist.md": {
    updated: "Updated 2h ago",
    doc: {
      title: "Q3 launch checklist",
      paragraphs: ["Everything that has to be true before the launch on Sep 30. Tick it off as it lands."],
      bullets: [
        "[x] Pricing page copy final",
        "[x] Changelog drafted",
        "[ ] Onboarding emails scheduled",
        "[ ] Support macros updated",
        "[ ] Launch post reviewed",
      ],
    },
  },
  "q3-launch-budget.csv": {
    updated: "Updated yesterday",
    table: [
      ["Channel", "Weekly", "Weeks", "Total"],
      ["Search", "1,200", "6", "=B2*C2"],
      ["Social", "800", "6", "=B3*C3"],
      ["Newsletter", "300", "4", "=B4*C4"],
      ["Events", "2,500", "1", "=B5*C5"],
      ["Total", "=SUM(B2:B5)", "", "=SUM(D2:D5)"],
    ],
    sheet: {
      styles: {
        "5:0": {
          bold: true,
        },
        "1:3": {
          format: "currency",
        },
        "2:3": {
          format: "currency",
        },
        "3:3": {
          format: "currency",
        },
        "4:3": {
          format: "currency",
        },
        "5:3": {
          format: "currency",
          bold: true,
        },
      },
    },
  },
  "design-tokens-naming.md": {
    updated: "Updated Mon",
    doc: {
      title: "Design tokens – naming guide",
      paragraphs: [
        "Tokens are named for what they do, not for how they look: color-text-muted, not gray-500. A name reads from the general to the specific.",
      ],
      bullets: [
        "Category first: color, space, radius, shadow",
        "Then the role: text, surface, line",
        "State last: hover, pressed, disabled",
      ],
    },
  },
};
const sampleSources = [
  zr[0],
  {
    ...zr[1],
    artifact: "design-tokens-naming.md",
  },
  {
    ...zr[2],
    artifact: "q3-launch-checklist.md",
  },
  {
    id: "budget",
    title: "Q3 launch budget",
    source: "sheets.google.com",
    mark: "S",
    artifact: "q3-launch-budget.csv",
  },
];
function WorkspacePanel({ tools = Rr, sources = zr, onOpen }) {
  const [r, i] = useState("");
  return (
    <div className="ui-asw">
      <label className="ui-asw__address">
        <Icon icon={Search01Icon} size={14} />
        <input
          value={r}
          onChange={(e) => i(e.target.value)}
          placeholder="Search or enter URL"
          aria-label="Search or enter URL"
        />
      </label>
      <section className="ui-asw__section" aria-label="Tools">
        <h3 className="ui-asw__label">Tools</h3>
        {tools.length === 0 && <p className="ui-asw__empty">No tools connected yet</p>}
        {tools.length > 0 && (
          <div className="ui-asw__list">
            {tools.map((e) => (
              <div key={e.id} className="ui-asw__row">
                <button type="button" className="ui-asw__open" onClick={() => onOpen?.(e.id)}>
                  <span className="ui-asw__tile">
                    <Icon icon={e.icon} size={15} />
                  </span>
                  <span className="ui-asw__name" title={e.label}>
                    {e.label}
                  </span>
                  {e.shortcut && <kbd className="ui-asw__kbd">{e.shortcut}</kbd>}
                </button>
                <button type="button" className="ui-asw__more" aria-label={`More for ${e.label}`}>
                  <Icon icon={MoreHorizontalIcon} size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="ui-asw__section" aria-label="Suggested">
        <h3 className="ui-asw__label">Suggested</h3>
        {sources.length === 0 && <p className="ui-asw__empty">Nothing suggested right now</p>}
        {sources.length > 0 && (
          <div className="ui-asw__list">
            {sources.map((e) => (
              <button
                key={e.id}
                type="button"
                className="ui-asw__row ui-asw__open ui-asw__source"
                onClick={() => onOpen?.(e.id)}
              >
                <span className="ui-asw__tile ui-asw__tile--mark">{e.mark ?? xt(e.title).toUpperCase()}</span>
                <span className="ui-asw__text">
                  <span className="ui-asw__name" title={e.title}>
                    {e.title}
                  </span>
                  <span className="ui-asw__meta" title={e.source}>
                    {e.source}
                  </span>
                </span>
                <span className="ui-asw__go">
                  <Icon icon={ArrowUpRight01Icon} size={14} />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
export {
  AnalyticsIcon,
  UserIcon,
  Moon02Icon,
  fileKinds,
  useShellWorkArea,
  sampleSources,
  Sun03Icon,
  CursorTextIcon,
  FilterIcon,
  SettingsIcon,
  CheckListIcon,
  CreditCardIcon,
  QuoteDownIcon,
  UserAdd01Icon,
  TextFontIcon,
  useToast,
  Table01Icon,
  ArrowLeft01Icon,
  Plug01Icon,
  fileGlyph,
  sampleArtifacts,
  CurrencyIcon,
  GridViewIcon,
  DashboardSquare02Icon,
  Book02Icon,
  ChatsIcon,
  ArrowUp01Icon,
  Spinner,
  EmptyState,
  Wireframe,
  Flag,
  MenuSelect,
  ShellPopover,
  SortButton,
  Skeleton,
  ShellMenu,
  UserMultiple02Icon,
  useWorkArea,
  Icon,
  SectionHead,
  ArtifactChips,
  TemplateCard,
  SearchField,
  ComputerIcon,
  BarPick,
  FilterButton,
  AppShell,
  Loading,
  Tabs,
  rovingKey,
  defaultProjects,
  ViewToggle,
  PaintBoardIcon,
  WorkspacePanel,
  CommandLineIcon,
  SidebarRightIcon,
  TranslateIcon,
};
export {
  Activity01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Copy01Icon,
  Delete02Icon,
  File01Icon,
  FileCodeIcon,
  Folder01Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  PinIcon,
  PlusSignIcon,
  Search01Icon,
  SidebarLeftIcon,
  Tick02Icon,
} from "./icons";
