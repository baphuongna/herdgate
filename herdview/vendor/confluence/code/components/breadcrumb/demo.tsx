/* Adapted from Affect UI (components/breadcrumb-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { Breadcrumb, type BreadcrumbItem, type HugeIcon } from "./index";
import "./demo.css";

const folder: HugeIcon = [["path", {
  d: "M8 7H16.75C18.8567 7 19.91 7 20.6667 7.50559C20.9943 7.72447 21.2755 8.00572 21.4944 8.33329C22 9.08996 22 10.1433 22 12.25C22 15.7612 22 17.5167 21.1573 18.7779C20.7926 19.3238 20.3238 19.7926 19.7779 20.1573C18.5167 21 16.7612 21 13.25 21H12C7.28595 21 4.92893 21 3.46447 19.5355C2 18.0711 2 15.714 2 11V7.94427C2 6.1278 2 5.21956 2.38032 4.53806C2.65142 4.05227 3.05227 3.65142 3.53806 3.38032C4.21956 3 5.1278 3 6.94427 3C8.10802 3 8.6899 3 9.19926 3.19101C10.3622 3.62712 10.8418 4.68358 11.3666 5.73313L12 7",
  stroke: "currentColor", strokeLinecap: "round", strokeWidth: 1.5,
}]];

const glyph = { xmlns: "http://www.w3.org/2000/svg", width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, className: "bcr-democ__icon" } as const;
const FolderIcon = () => <svg {...glyph}><path {...folder[0][1]} strokeLinejoin="round" /></svg>;
const PlayIcon = () => (
  <svg {...glyph}>
    <circle cx="12" cy="12" r="10" />
    <path d="M15.9453 12.3948C15.7686 13.0215 14.9333 13.4644 13.2629 14.3502C11.648 15.2064 10.8406 15.6346 10.1899 15.4625C9.9209 15.3913 9.6758 15.2562 9.47812 15.0701C9 14.6198 9 13.7465 9 12C9 10.2535 9 9.38018 9.47812 8.92995C9.6758 8.74381 9.9209 8.60868 10.1899 8.53753C10.8406 8.36544 11.648 8.79357 13.2629 9.64983C14.9333 10.5356 15.7686 10.9785 15.9453 11.6052C16.0182 11.8639 16.0182 12.1361 15.9453 12.3948Z" strokeLinejoin="round" />
  </svg>
);
const FileIcon = () => (
  <svg {...glyph}>
    <path d="M8 17H16M8 13H12" strokeLinecap="round" />
    <path d="M13 2.5V3C13 5.82843 13 7.24264 13.8787 8.12132C14.7574 9 16.1716 9 19 9H19.5M20 10.6569V14C20 17.7712 20 19.6569 18.8284 20.8284C17.6569 22 15.7712 22 12 22C8.22876 22 6.34315 22 5.17157 20.8284C4 19.6569 4 17.7712 4 14V9.45584C4 6.21082 4 4.58831 4.88607 3.48933C5.06508 3.26731 5.26731 3.06508 5.48933 2.88607C6.58831 2 8.21082 2 11.4558 2C12.1614 2 12.5141 2 12.8372 2.11401C12.9044 2.13772 12.9702 2.165 13.0345 2.19575C13.3436 2.34355 13.593 2.593 14.0919 3.09188L18.8284 7.82843C19.4065 8.40649 19.6955 8.69552 19.8478 9.06306C20 9.4306 20 9.83935 20 10.6569Z" strokeLinecap="round" />
  </svg>
);
const GoIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" color="currentColor" className="bcr-democ__go" strokeWidth="1.5" stroke="currentColor">
    <path d="M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const names: Record<string, string> = {
  agents: "Agents", kb: "Knowledge base", research: "Research bot", support: "Support triage", release: "Release notes writer",
  runs: "Runs", sources: "Sources",
  "4821": "Run #4821 · Summarise Q3 support tickets and draft a fix plan for the export timeout",
  "4820": "Run #4820 · Weekly competitor digest", "4819": "Run #4819 · Pricing page review",
  handbook: "support-handbook.md", pdf: "pricing-2026.pdf",
};
const metas: Record<string, string> = {
  "4821": "Finished 4 min ago · 23 tool calls", "4820": "Finished yesterday · 41 tool calls", "4819": "Failed on Monday · 7 tool calls",
  handbook: "Edited 2 days ago", pdf: "Added last week",
};
const bots = [
  { id: "research", meta: "Weekdays at 9:00" },
  { id: "support", meta: "On new tickets" },
  { id: "release", meta: "On every merge" },
];
const runs = [
  { id: "4821", meta: metas["4821"] },
  { id: "4820", meta: metas["4820"] },
  { id: "4819", meta: metas["4819"] },
];

type Row = { label: string; meta: string; next: string };
const botRows = (): Row[] => [{ label: "Runs", meta: "3 runs", next: "runs" }, { label: "Sources", meta: "1 file", next: "sources" }];
const runRows: Row[] = runs.map(({ id, meta }) => ({ label: names[id], meta, next: id }));
const pages: Record<string, { rows?: Row[] }> = {
  "": { rows: [{ label: "Agents", meta: "3 agents", next: "agents" }, { label: "Knowledge base", meta: "2 files", next: "kb" }] },
  agents: { rows: bots.map(({ id, meta }) => ({ label: names[id], meta, next: id })) },
  kb: { rows: [{ label: names.handbook, meta: metas.handbook, next: "handbook" }, { label: names.pdf, meta: metas.pdf, next: "pdf" }] },
  "agents/research": { rows: botRows() },
  "agents/support": { rows: botRows() },
  "agents/release": { rows: botRows() },
  "agents/research/runs": { rows: runRows },
  "agents/support/runs": { rows: runRows },
  "agents/release/runs": { rows: runRows },
  "agents/research/sources": { rows: [{ label: names.handbook, meta: metas.handbook, next: "handbook" }] },
};

/** The card from the upstream page: click a crumb or a row to move up or down the trail. */
export default function BreadcrumbDemo() {
  const [path, setPath] = useState<string[]>(["agents", "research", "runs", "4821"]);
  const key = path.join("/");
  const leaf = path.at(-1);
  const rows = pages[key]?.rows;

  const trail: BreadcrumbItem[] = [
    { label: "Acme", icon: folder, onClick: () => setPath([]) },
    ...path.map((id, i) => ({ label: names[id], onClick: i < path.length - 1 ? () => setPath(path.slice(0, i + 1)) : undefined })),
  ];

  return (
    <div className="bcr-demo">
      <section className="bcr-democ" aria-label="Workspace">
        <header className="bcr-democ__bar"><Breadcrumb items={trail} maxItems={5} /></header>
        <div key={key} className="bcr-democ__body">
          {rows ? (
            <ul className="bcr-democ__rows">
              {rows.map((row) => (
                <li key={row.next}>
                  <button type="button" className="bcr-democ__row" onClick={() => setPath([...path, row.next])}>
                    <FolderIcon />
                    <span className="bcr-democ__name" dir="auto">{row.label}</span>
                    <span className="bcr-democ__meta">{row.meta}</span>
                    <GoIcon />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="bcr-democ__leaf">
              {leaf && /^\d+$/.test(leaf) ? <PlayIcon /> : <FileIcon />}
              <span className="bcr-democ__leaf-text">
                <span className="bcr-democ__name" dir="auto">{names[leaf ?? ""]}</span>
                <span className="bcr-democ__meta">{metas[leaf ?? ""]}</span>
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
