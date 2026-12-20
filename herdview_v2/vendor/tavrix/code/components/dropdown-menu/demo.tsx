/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { createElement, useState } from "react";
import { DropdownMenu, type DropdownMenuItem, type HugeIcon } from "./index";
import "./demo.css";

/* Icons: Hugeicons Free (MIT, © Hugeicons, hugeicons.com), as the upstream preview loads them */
const ArrowDown01Icon: HugeIcon = [["path",{"d":"M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}]];
const Clock01Icon: HugeIcon = [["circle",{"cx":"12","cy":"12","r":"10","stroke":"currentColor","strokeWidth":"1.5","key":"0"}],["path",{"d":"M12 8V12L14 14","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}]];
const Coins01Icon: HugeIcon = [["ellipse",{"cx":"15.5","cy":"11","rx":"6.5","ry":"2","stroke":"currentColor","strokeWidth":"1.5","key":"0"}],["path",{"d":"M22 15.5C22 16.6046 19.0899 17.5 15.5 17.5C11.9101 17.5 9 16.6046 9 15.5","stroke":"currentColor","strokeWidth":"1.5","key":"1"}],["path",{"d":"M22 11V19.8C22 21.015 19.0899 22 15.5 22C11.9101 22 9 21.015 9 19.8V11","stroke":"currentColor","strokeWidth":"1.5","key":"2"}],["ellipse",{"cx":"8.5","cy":"4","rx":"6.5","ry":"2","stroke":"currentColor","strokeWidth":"1.5","key":"3"}],["path",{"d":"M6 11C4.10819 10.7698 2.36991 10.1745 2 9M6 16C4.10819 15.7698 2.36991 15.1745 2 14","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"4"}],["path",{"d":"M6 21C4.10819 20.7698 2.36991 20.1745 2 19L2 4","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"5"}],["path",{"d":"M15 6V4","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"6"}]];
const Copy01Icon: HugeIcon = [["path",{"d":"M7.5 14.5C7.5 11.2002 7.5 9.55025 8.52513 8.52513C9.55025 7.5 11.2002 7.5 14.5 7.5C17.7998 7.5 19.4497 7.5 20.4749 8.52513C21.5 9.55025 21.5 11.2002 21.5 14.5C21.5 17.7998 21.5 19.4497 20.4749 20.4749C19.4497 21.5 17.7998 21.5 14.5 21.5C11.2002 21.5 9.55025 21.5 8.52513 20.4749C7.5 19.4497 7.5 17.7998 7.5 14.5Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M7.5 16.5C6.10355 16.5 5.40533 16.5 4.84402 16.3036C3.83866 15.9518 3.0482 15.1613 2.69641 14.156C2.5 13.5947 2.5 12.8964 2.5 11.5V9.5C2.5 6.20017 2.5 4.55025 3.52513 3.52513C4.55025 2.5 6.20017 2.5 9.5 2.5H11.5C12.8964 2.5 13.5947 2.5 14.156 2.69641C15.1613 3.0482 15.9518 3.83866 16.3036 4.84402C16.5 5.40533 16.5 6.10355 16.5 7.5","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}]];
const Delete02Icon: HugeIcon = [["path",{"d":"M19.5 5.5L18.8803 15.5251C18.7219 18.0864 18.6428 19.3671 18.0008 20.2879C17.6833 20.7431 17.2747 21.1273 16.8007 21.416C15.8421 22 14.559 22 11.9927 22C9.42312 22 8.1383 22 7.17905 21.4149C6.7048 21.1257 6.296 20.7408 5.97868 20.2848C5.33688 19.3626 5.25945 18.0801 5.10461 15.5152L4.5 5.5","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M3 5.5H21M16.0557 5.5L15.3731 4.09173C14.9196 3.15626 14.6928 2.68852 14.3017 2.39681C14.215 2.3321 14.1231 2.27454 14.027 2.2247C13.5939 2 13.0741 2 12.0345 2C10.9688 2 10.436 2 9.99568 2.23412C9.8981 2.28601 9.80498 2.3459 9.71729 2.41317C9.32164 2.7167 9.10063 3.20155 8.65861 4.17126L8.05292 5.5","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M9.5 16.5L9.5 10.5","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"2"}],["path",{"d":"M14.5 16.5L14.5 10.5","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"3"}]];
const Folder01Icon: HugeIcon = [["path",{"d":"M8 7H16.75C18.8567 7 19.91 7 20.6667 7.50559C20.9943 7.72447 21.2755 8.00572 21.4944 8.33329C22 9.08996 22 10.1433 22 12.25C22 15.7612 22 17.5167 21.1573 18.7779C20.7926 19.3238 20.3238 19.7926 19.7779 20.1573C18.5167 21 16.7612 21 13.25 21H12C7.28595 21 4.92893 21 3.46447 19.5355C2 18.0711 2 15.714 2 11V7.94427C2 6.1278 2 5.21956 2.38032 4.53806C2.65142 4.05227 3.05227 3.65142 3.53806 3.38032C4.21956 3 5.1278 3 6.94427 3C8.10802 3 8.6899 3 9.19926 3.19101C10.3622 3.62712 10.8418 4.68358 11.3666 5.73313L12 7","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"0"}]];
const MoreHorizontalIcon: HugeIcon = [["path",{"d":"M6.00449 12.5V12M18.0045 12.5V12M12.0045 12.5V12M7.00449 12.5C7.00449 11.9477 6.55677 11.5 6.00449 11.5C5.4522 11.5 5.00449 11.9477 5.00449 12.5C5.00449 13.0523 5.4522 13.5 6.00449 13.5C6.55677 13.5 7.00449 13.0523 7.00449 12.5ZM19.0045 12.5C19.0045 11.9477 18.5568 11.5 18.0045 11.5C17.4522 11.5 17.0045 11.9477 17.0045 12.5C17.0045 13.0523 17.4522 13.5 18.0045 13.5C18.5568 13.5 19.0045 13.0523 19.0045 12.5ZM13.0045 12.5C13.0045 11.9477 12.5568 11.5 12.0045 11.5C11.4522 11.5 11.0045 11.9477 11.0045 12.5C11.0045 13.0523 11.4522 13.5 12.0045 13.5C12.5568 13.5 13.0045 13.0523 13.0045 12.5Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}]];
const Notification03Icon: HugeIcon = [["path",{"d":"M20 18.5011L18.349 7.93407C17.8603 4.80601 15.166 2.5 12 2.5C8.83398 2.5 6.13971 4.80601 5.65098 7.93407L4 18.5011","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M20 18.5C20 16.8431 16.4183 15.5 12 15.5C7.58172 15.5 4 16.8431 4 18.5C4 20.1569 7.58172 21.5 12 21.5C16.4183 21.5 20 20.1569 20 18.5Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M13 18.5H11","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"2"}]];
const RepeatIcon: HugeIcon = [["path",{"d":"M16.3884 3L17.3913 3.97574C17.8393 4.41165 18.0633 4.62961 17.9844 4.81481C17.9056 5 17.5888 5 16.9552 5H9.19422C5.22096 5 2 8.13401 2 12C2 13.4872 2.47668 14.8662 3.2895 16","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M7.61156 21L6.60875 20.0243C6.16074 19.5883 5.93673 19.3704 6.01557 19.1852C6.09441 19 6.4112 19 7.04478 19H14.8058C18.779 19 22 15.866 22 12C22 10.5128 21.5233 9.13383 20.7105 8","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}]];
const Target02Icon: HugeIcon = [["path",{"d":"M17 12C17 14.7614 14.7614 17 12 17C9.23858 17 7 14.7614 7 12C7 9.23858 9.23858 7 12 7","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M14 2.20004C13.3538 2.06886 12.6849 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 11.3151 21.9311 10.6462 21.8 10","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M12.0303 11.9625L16.5832 7.4096M19.7404 4.34462L19.1872 2.35748C19.0853 2.03011 18.6914 1.89965 18.4259 2.11662C16.9898 3.29018 15.4254 4.87091 16.703 7.36419C19.2771 8.56455 20.7466 6.94584 21.8733 5.5853C22.0975 5.3146 21.9623 4.90767 21.6247 4.81005L19.7404 4.34462Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"2"}]];
const TestTube01Icon: HugeIcon = [["path",{"d":"M8 2H16","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M16.2187 13.0044L15.9921 13.6151C15.5219 14.65 14.1115 15.7439 11.7609 14.3182C10.2471 13.4001 8.93663 12.6631 7.9997 13.16L7.21891 13.5412","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M14.5323 2V8.56602C14.5323 9.27829 14.5323 9.63442 14.6304 9.97222C14.7285 10.31 14.9197 10.612 15.3021 11.216L17.2861 14.35C19.4275 17.7326 20.4982 19.4238 19.7751 20.7119C19.0519 22 17.0317 22 12.9914 22H11.0086C6.96825 22 4.94807 22 4.22495 20.7119C3.50182 19.4238 4.57251 17.7326 6.71389 14.35L8.69792 11.216C9.08029 10.612 9.27148 10.31 9.36961 9.97222C9.46773 9.63442 9.46773 9.27829 9.46773 8.56602V2","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"2"}],["path",{"d":"M15.125 19H15M15.25 19C15.25 19.1381 15.1381 19.25 15 19.25C14.8619 19.25 14.75 19.1381 14.75 19C14.75 18.8619 14.8619 18.75 15 18.75C15.1381 18.75 15.25 18.8619 15.25 19Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"3"}],["path",{"d":"M10.125 17H10M10.25 17C10.25 17.1381 10.1381 17.25 10 17.25C9.86193 17.25 9.75 17.1381 9.75 17C9.75 16.8619 9.86193 16.75 10 16.75C10.1381 16.75 10.25 16.8619 10.25 17Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"4"}]];
const TimeQuarterPassIcon: HugeIcon = [["path",{"d":"M15 2H10","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M4 13.5C4 8.80558 7.80558 5 12.5 5C14.8472 5 16.9722 5.95139 18.5104 7.48959M18.5104 7.48959C20.0486 9.02779 21 11.1528 21 13.5C21 18.1944 17.1944 22 12.5 22H3M18.5104 7.48959L20 6","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M8 19H3","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"2"}],["path",{"d":"M6 16H3","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"3"}],["path",{"d":"M12.5 13.5L16 10","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"4"}]];
const Link01Icon: HugeIcon = [["path",{"d":"M9.14339 10.691L9.35031 10.4841C11.329 8.50532 14.5372 8.50532 16.5159 10.4841C18.4947 12.4628 18.4947 15.671 16.5159 17.6497L13.6497 20.5159C11.671 22.4947 8.46279 22.4947 6.48405 20.5159C4.50532 18.5372 4.50532 15.329 6.48405 13.3503L6.9484 12.886","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M17.0516 11.114L17.5159 10.6497C19.4947 8.67095 19.4947 5.46279 17.5159 3.48405C15.5372 1.50532 12.329 1.50532 10.3503 3.48405L7.48405 6.35031C5.50532 8.32904 5.50532 11.5372 7.48405 13.5159C9.46279 15.4947 12.671 15.4947 14.6497 13.5159L14.8566 13.309","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"1"}]];
const Archive02Icon: HugeIcon = [["path",{"d":"M7 21H16.9999C19.3569 21 20.5354 21 21.2677 20.2678C21.9999 19.5355 21.9999 18.357 21.9999 16C21.9999 13.643 21.9999 12.4645 21.2677 11.7322C20.5354 11 19.3569 11 16.9999 11H7C4.64302 11 3.46453 11 2.7323 11.7322C2.00007 12.4644 2.00005 13.6429 2 15.9999C1.99995 18.357 1.99993 19.5355 2.73217 20.2677C3.4644 21 4.64294 21 7 21Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M4 11C4.00005 9.59977 4.00008 8.89966 4.27263 8.36485C4.5123 7.89455 4.89469 7.51218 5.365 7.27253C5.89981 7 6.59993 7 8.00015 7H16C17.4001 7 18.1002 7 18.635 7.27248C19.1054 7.51217 19.4878 7.89462 19.7275 8.36502C20 8.8998 20 9.59987 20 11","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M6 7C6.00004 5.5998 6.00006 4.89969 6.27259 4.3649C6.51227 3.89457 6.89467 3.51218 7.36501 3.27252C7.89981 3 8.59991 3 10.0001 3H14C15.4001 3 16.1002 3 16.635 3.27248C17.1054 3.51217 17.4878 3.89462 17.7275 4.36502C18 4.8998 18 5.59987 18 7","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"2"}],["path",{"d":"M16 15L15.7 15.4C15.1111 16.1851 14.8167 16.5777 14.3944 16.7889C13.9721 17 13.4814 17 12.5 17H11.5C10.5186 17 10.0279 17 9.60557 16.7889C9.18328 16.5777 8.88885 16.1851 8.3 15.4L8 15","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"3"}]];
const SortingAZ01Icon: HugeIcon = [["path",{"d":"M15.9367 2L16.417 2.45852C16.8461 2.8682 17.0606 3.07305 16.9851 3.2471C16.9096 3.42115 16.6062 3.42115 15.9993 3.42115H8.56617C5.49108 3.42115 2.88649 5.34451 2 8","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M8.02139 22L7.58291 21.5792C7.15391 21.1674 6.93942 20.9616 7.01491 20.7866C7.0904 20.6117 7.39375 20.6117 8.00043 20.6117H15.432C18.5102 20.6117 21.1169 18.6739 22 16","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M15 9.5H17.9474C18.5675 9.5 18.8775 9.5 18.9601 9.70009C19.0427 9.90019 18.8317 10.1402 18.4098 10.6203L15.9846 13.3797C15.5627 13.8598 15.3517 14.0998 15.4343 14.2999C15.5169 14.5 15.8269 14.5 16.447 14.5H19","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"2"}],["path",{"d":"M3 14.5L4.75464 10.5877C5.07987 9.86258 5.24249 9.5 5.5 9.5C5.75751 9.5 5.92013 9.86258 6.24536 10.5877L8 14.5","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"3"}],["path",{"d":"M11 12H12","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"4"}]];

/** What @hugeicons/react's HugeiconsIcon renders: the trigger and row glyphs */
function HugeiconsIcon({ icon, size = 24, strokeWidth }: { icon: HugeIcon; size?: number; strokeWidth?: number }) {
  const stroke = strokeWidth === undefined ? {} : { strokeWidth, stroke: "currentColor" };
  return createElement(
    "svg",
    { xmlns: "http://www.w3.org/2000/svg", width: size, height: size, viewBox: "0 0 24 24", fill: "none", color: "currentColor", className: "", ...stroke },
    icon.map(([tag, attrs]) => createElement(tag, { ...attrs, ...stroke, key: attrs.key })),
  );
}

type Run = { id: string; name: string; started: string; at: number; secs: number; cost: number; folder: string };

const runs: Run[] = [
  { id: "evals", name: "Nightly evals", started: "Today 14:02", at: 3, secs: 392, cost: 1.84, folder: "Evals" },
  { id: "docs", name: "Docs sync", started: "Today 13:50", at: 2, secs: 125, cost: 0.31, folder: "Agents" },
  { id: "notes", name: "Release notes", started: "Today 11:12", at: 1, secs: 708, cost: 3.2, folder: "Agents" },
];

const sorts: { id: string; label: string; icon: HugeIcon; by: (a: Run, b: Run) => number }[] = [
  { id: "newest", label: "Newest", icon: Clock01Icon, by: (a, b) => b.at - a.at },
  { id: "longest", label: "Longest", icon: TimeQuarterPassIcon, by: (a, b) => b.secs - a.secs },
  { id: "cost", label: "Most expensive", icon: Coins01Icon, by: (a, b) => b.cost - a.cost },
  { id: "name", label: "Name", icon: SortingAZ01Icon, by: (a, b) => a.name.localeCompare(b.name) },
];

const folders = [
  { name: "Evals", icon: Target02Icon },
  { name: "Agents", icon: Folder01Icon },
  { name: "Experiments", icon: TestTube01Icon },
  { name: "Archive", icon: Archive02Icon },
];

const duration = (secs: number) => `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, "0")}s`;

/** The preview from the upstream page: a runs list with the first run's menu open; picks show in the note below. */
export function DropdownMenuDemo() {
  const [sortId, setSortId] = useState("newest");
  const [folderOf, setFolderOf] = useState<Record<string, string>>(() => Object.fromEntries(runs.map((run) => [run.id, run.folder])));
  const [notify, setNotify] = useState<Record<string, boolean>>({ evals: true });
  const [note, setNote] = useState("Open a run's menu – ⋯ or ↓ on it");
  const [openId, setOpenId] = useState<string | null>("evals");

  const sort = sorts.find((s) => s.id === sortId) ?? sorts[0];
  const sorted = [...runs].sort(sort.by);

  const runItems = (run: Run): DropdownMenuItem[] => [
    { label: "Rerun", icon: RepeatIcon, shortcut: "⌘R", onSelect: () => setNote(`Rerun queued for ${run.name}`) },
    { label: "Duplicate", icon: Copy01Icon, shortcut: "⌘D", onSelect: () => setNote(`${run.name} duplicated`) },
    { label: "Copy link", icon: Link01Icon, shortcut: "⌘L", onSelect: () => setNote("Link copied") },
    {
      label: "Move to",
      icon: Folder01Icon,
      divider: true,
      submenu: folders.map((f) => ({
        label: f.name,
        icon: f.icon,
        checked: folderOf[run.id] === f.name,
        onSelect: () => {
          setFolderOf((current) => ({ ...current, [run.id]: f.name }));
          setNote(`${run.name} moved to ${f.name}`);
        },
      })),
    },
    {
      label: "Notify when done",
      icon: Notification03Icon,
      type: "checkbox",
      checked: Boolean(notify[run.id]),
      keepOpen: true,
      onSelect: () => setNotify((current) => ({ ...current, [run.id]: !current[run.id] })),
    },
    { label: "Delete run", icon: Delete02Icon, danger: true, divider: true, onSelect: () => setNote(`${run.name} would be deleted – kept for the demo`) },
  ];

  return (
    <div className="dm-demo">
      <section className="dm-demo__card" aria-label="Runs">
        <header className="dm-demo__head">
          <h3 className="dm-demo__title">Runs</h3>
          <DropdownMenu
            align="end"
            title="Sort by"
            items={sorts.map((s) => ({ label: s.label, icon: s.icon, checked: s.id === sortId, onSelect: () => setSortId(s.id) }))}
            trigger={({ triggerProps }) => (
              <button type="button" className="dm-demo__sort" {...triggerProps}>
                <span className="dm-demo__muted">Sort:</span> {sort.label}
                <HugeiconsIcon icon={ArrowDown01Icon} size={13} strokeWidth={1.8} />
              </button>
            )}
          />
        </header>
        <ul className="dm-demo__rows">
          {sorted.map((run) => (
            <li key={run.id} className="dm-demo__row">
              <span className="dm-demo__glyph" aria-hidden="true">
                <HugeiconsIcon icon={folders.find((f) => f.name === folderOf[run.id])?.icon ?? Folder01Icon} size={15} strokeWidth={1.5} />
              </span>
              <span className="dm-demo__text">
                <span className="dm-demo__name">{run.name}</span>
                <span className="dm-demo__meta">
                  {run.started} · {duration(run.secs)} · ${run.cost.toFixed(2)}
                </span>
              </span>
              <DropdownMenu
                align="end"
                items={runItems(run)}
                open={openId === run.id}
                onOpenChange={(open) => setOpenId(open ? run.id : null)}
                trigger={({ triggerProps }) => (
                  <button type="button" className="dm-demo__more" aria-label={`Actions for ${run.name}`} {...triggerProps}>
                    <HugeiconsIcon icon={MoreHorizontalIcon} size={16} strokeWidth={1.8} />
                  </button>
                )}
              />
            </li>
          ))}
        </ul>
        <p className="dm-demo__note" aria-live="polite">
          {note}
        </p>
      </section>
    </div>
  );
}

export default DropdownMenuDemo;
