
/* Adapted from Affect UI (illustrations/inspect-agent-card.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/*
 * Inspect Agent Card – an agent card seen like a selection in a design tool: tilted back, with a
 * blue frame, spacing numbers and a red guide walking through its rows. Decorative, one file
 * plus ./index.css.
 */

const ClaudeMark = () => (
  <svg viewBox="0 0 1200 1200" aria-hidden="true"><path fill="#D97757" d="M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z" /></svg>
);
const CodeMark = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-iac-strong)" }}><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" /></svg>
);
const NotionMark = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-iac-strong)" }}><path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" /></svg>
);
const GithubMark = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-iac-strong)" }}><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" /></svg>
);
const SlackMark = () => (
  <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
    <g transform="translate(0 0)"><path d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z" fill="#36C5F0" /><path d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z" fill="#36C5F0" /></g>
    <g transform="translate(26.28 0)"><path d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z" fill="#2EB67D" /><path d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z" fill="#2EB67D" /></g>
    <g transform="translate(0 26.28)"><path d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z" fill="#E01E5A" /><path d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z" fill="#E01E5A" /></g>
    <g transform="translate(26.28 26.28)"><path d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z" fill="#ECB22E" /><path d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z" fill="#ECB22E" /></g>
  </svg>
);
const StripeMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#635BFF" /><path fill="#fff" transform="translate(5 5) scale(0.5833)" d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z" /></svg>
);
const SpinnerMark = () => (
  <svg className="ui-iac__spin" width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
    <path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" />
  </svg>
);
const CheckMark = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 14L8.5 17.5L19 6.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" /></svg>
);
export type InspectAgentStatus = "running" | "done";

export type InspectAgent = {
  /** Name shown in the card */
  name: string;
  /** Model line under the name */
  model?: string;
  /** Avatar mark – defaults to the first two letters of the name */
  avatar?: ReactNode;
  /** Tool marks in front of the task */
  tools?: ReactNode[];
  /** Task line */
  task: string;
  /** Running or done; defaults to running */
  status?: InspectAgentStatus;
  /** Cost shown at the bottom */
  cost?: string;
  /** Time shown next to the cost */
  time?: string;
};

export type InspectAgentCardProps = {
  /** The card to inspect */
  agent?: InspectAgent;
  /** Card faded out above it – null leaves it out */
  above?: InspectAgent | null;
  /** Walk the selection through the rows; false holds it on the header */
  playing?: boolean;
  /** How long the selection stays on a row, in ms */
  hold?: number;
  /** Wait before the first selection, in ms */
  delay?: number;
  /** Tilted the other way and fading out to the left, with the edge marks on the right */
  mirror?: boolean;
  /** No tilt */
  flat?: boolean;
  /** Extra class on the root */
  className?: string;
};

const defaultAgent: InspectAgent = {
  name: "Coder",
  model: "GPT-6 Sol",
  avatar: <CodeMark />,
  tools: [<GithubMark key="github" />, <StripeMark key="stripe" />],
  task: "Build the page and wire up checkout",
  status: "running",
  cost: "$0.42",
  time: "48s",
};

const defaultAbove: InspectAgent = {
  name: "Researcher",
  model: "Sonnet 5.5",
  avatar: <ClaudeMark />,
  tools: [<NotionMark key="notion" />, <SlackMark key="slack" />],
  task: "Compare the pricing of five competitors",
  status: "done",
  cost: "$0.18",
  time: "55s",
};

type Row = {
  name: string;
  x: number;
  top: number;
  height: number;
  width: number;
  card: { x: number; y: number; w: number; h: number };
};
type Layout = { x: number; y: number; w: number; h: number; rows: Row[] };

/** Position of an element inside a container, walking up through offset parents. */
function offset(element: HTMLElement, stop: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let node = element; node && node !== stop; node = node.offsetParent as HTMLElement) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x, y };
}

function useSelection(stage: React.RefObject<HTMLDivElement | null>, playing: boolean, hold: number, delay: number) {
  const [layout, setLayout] = useState<Layout | null>(null);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);

  // Measure the main card and every marked row, then keep the numbers fresh on resize.
  useLayoutEffect(() => {
    const root = stage.current;
    const main = root?.querySelector<HTMLElement>("[data-main]");
    if (!root || !main) return;
    const measure = () => {
      const origin = offset(main, root);
      const rows = [...root.querySelectorAll<HTMLElement>("[data-row]")]
        .sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order))
        .map((row) => {
          const card = row.closest<HTMLElement>("[data-card]") ?? main;
          const c = offset(card, root);
          const box = { x: c.x - origin.x, y: c.y - origin.y, w: card.offsetWidth, h: card.offsetHeight };
          const at = offset(row, card);
          const style = getComputedStyle(row);
          const left = parseFloat(style.paddingLeft) || 0;
          const right = parseFloat(style.paddingRight) || 0;
          return {
            name: row.dataset.row ?? "",
            x: box.x + at.x + left,
            top: box.y + at.y,
            height: row.offsetHeight,
            width: row.offsetWidth - left - right,
            card: box,
          };
        });
      setLayout({ x: origin.x, y: origin.y, w: main.offsetWidth, h: main.offsetHeight, rows });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    return () => observer.disconnect();
  }, [stage]);

  const count = layout?.rows.length ?? 0;
  useEffect(() => {
    if (!count) return;
    if (!playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIndex(0);
      setShown(true);
      return;
    }
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
    let current = 0;
    const step = () => {
      setIndex(current);
      later(() => setShown(true), 30);
      later(() => setShown(false), 590 + delay);
      later(() => {
        current = (current + 1) % count;
        step();
      }, 590 + delay + 180 + hold);
    };
    setShown(false);
    later(step, delay);
    return () => timers.forEach(window.clearTimeout);
  }, [count, playing, hold, delay]);

  const row = layout?.rows[index % (count || 1)];
  const style: CSSProperties | undefined = layout && row
    ? {
        "--x": `${layout.x}px`,
        "--y": `${layout.y}px`,
        "--w": `${layout.w}px`,
        "--h": `${layout.h}px`,
        "--cx": `${row.card.x}px`,
        "--cy": `${row.card.y}px`,
        "--cw": `${row.card.w}px`,
        "--ch": `${row.card.h}px`,
        "--ft": `${row.top - 10}px`,
        "--fh": `${row.height + 20}px`,
        "--rx": `${row.x}px`,
        "--rw": `${row.width}px`,
      } as CSSProperties
    : undefined;
  return { row, style, shown, last: !!layout && row === layout.rows[count - 1] };
}

function AgentCard({ agent, main = false }: { agent: InspectAgent; main?: boolean }) {
  const marked = (name: string, order: number) => (main ? { "data-row": name, "data-order": order } : {});
  return (
    <div className="ui-iac__card" data-card="" data-main={main ? "" : undefined}>
      <div className="ui-iac__top" {...marked("Header", 0)}>
        <span className="ui-iac__avatar">{agent.avatar ?? agent.name.slice(0, 2)}</span>
        <span className="ui-iac__who">
          <span className="ui-iac__name">{agent.name}</span>
          {agent.model && <span className="ui-iac__model">{agent.model}</span>}
        </span>
        <span className="ui-iac__status" data-status={agent.status ?? "running"}>
          {agent.status === "done" ? <CheckMark /> : <SpinnerMark />}
          {agent.status === "done" ? "Done" : "Running"}
        </span>
      </div>
      <p className="ui-iac__task" {...marked("Task", 1)}>
        {agent.tools && agent.tools.length > 0 && (
          <span className="ui-iac__tools">
            {agent.tools.slice(0, 3).map((tool, i) => <span className="ui-iac__tool" key={i}>{tool}</span>)}
          </span>
        )}
        {agent.task}
      </p>
      <div className="ui-iac__meta" {...marked("Meta", 2)}>
        <span className="ui-iac__cost">
          {agent.cost}
          {agent.time && <span className="ui-iac__time"> · {agent.time}</span>}
        </span>
      </div>
    </div>
  );
}

export function InspectAgentCard({
  agent = defaultAgent,
  above = defaultAbove,
  playing = true,
  hold = 1600,
  delay = 600,
  mirror = false,
  flat = false,
  className,
}: InspectAgentCardProps) {
  const stage = useRef<HTMLDivElement>(null);
  const { row, style, shown, last } = useSelection(stage, playing, hold, delay);
  return (
    <div
      className={["ui-iac", className].filter(Boolean).join(" ")}
      data-mirror={mirror ? "" : undefined}
      data-flat={flat ? "" : undefined}
      aria-hidden="true"
    >
      <div ref={stage} className="ui-iac__stage">
        <div className="ui-iac__main">
          {above && <div className="ui-iac__above"><AgentCard agent={above} /></div>}
          <AgentCard agent={agent} main />
        </div>
        {row && style && (
          <div className="ui-iac__marks" style={style}>
            <div
              className="ui-iac__select"
              data-shown={shown ? "" : undefined}
              data-last={last ? "" : undefined}
              data-other={row.card.y === 0 ? undefined : ""}
            >
              <span className="ui-iac__frame">
                <span className="ui-iac__box" />
                <span className="ui-iac__tag">
                  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2">
                    <rect x="1.5" y="2" width="9" height="3" rx="1" />
                    <rect x="1.5" y="7" width="6" height="3" rx="1" />
                  </svg>
                  {row.name}
                </span>
                <span className="ui-iac__handle ui-iac__handle--tl" />
                <span className="ui-iac__handle ui-iac__handle--tr" />
                <span className="ui-iac__handle ui-iac__handle--br" />
                <span className="ui-iac__handle ui-iac__handle--bl" />
                <span className="ui-iac__badge ui-iac__badge--blue ui-iac__badge--pad-top">10</span>
                <span className="ui-iac__badge ui-iac__badge--blue ui-iac__badge--pad-side">10</span>
              </span>
              <span className="ui-iac__guide" />
              <span className="ui-iac__badge ui-iac__badge--red ui-iac__badge--edge">0</span>
              <svg className="ui-iac__cursor" viewBox="0 0 24 24">
                <path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v1.5m0 0a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1.2a6 6 0 0 1-4.6-2.2L4.6 16.4a1.6 1.6 0 0 1 2.4-2.1L9 16V11" fill="#fff" stroke="#111" strokeWidth="1.3" strokeLinejoin="round" />
              </svg>
              <span className="ui-iac__size">W Fill <b>{Math.round(row.width)}px</b></span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
