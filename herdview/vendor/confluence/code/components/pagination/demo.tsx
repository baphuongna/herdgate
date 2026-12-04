/* Adapted from Affect UI (components/pagination demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { Pagination } from "./index";
import "./demo.css";

const TOTAL = 1284;
const SIZES = [25, 50, 100];
const NAMES = [
  "Summarise Q3 support tickets",
  "Translate the onboarding emails",
  "Tag new tickets by product area",
  "Clean up stale feature flags",
  "Review the pricing page copy",
  "Triage failing nightly evals",
  "Check invoices against contracts",
  "Weekly competitor digest",
  "Answer the security questionnaire",
  "Draft release notes for v2.14",
  "Summarise the all-hands recording",
  "Find duplicate leads in the CRM",
];
const AGENTS = ["Research bot", "Ops helper", "Release notes", "Support triage"];

const runTime = (i: number) => {
  const s = (18 + i * 37) % 290;
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
};

export function PaginationDemo() {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const rows = Array.from({ length: size }, (_, j) => {
    const i = (page - 1) * size + j;
    return { id: 4821 - i, name: NAMES[i % NAMES.length], agent: AGENTS[i % AGENTS.length], time: runTime(i) };
  });

  return (
    <div className="pgn-demo">
      <div className="pgn-democ">
        <header className="pgn-democ__head">
          <span className="pgn-democ__title">Runs</span>
          <span className="pgn-democ__count">1,284</span>
        </header>
        <ul className="pgn-democ__rows" key={`${page}-${size}`}>
          {rows.map((row) => (
            <li className="pgn-democ__row" key={row.id}>
              <span className="pgn-democ__id">#{row.id}</span>
              <span className="pgn-democ__name">{row.name}</span>
              <span className="pgn-democ__agent">{row.agent}</span>
              <span className="pgn-democ__time">{row.time}</span>
            </li>
          ))}
        </ul>
        <footer className="pgn-democ__foot">
          <Pagination page={page} onPageChange={setPage} total={TOTAL} pageSize={size} pageSizes={SIZES} onPageSizeChange={setSize} />
        </footer>
      </div>
    </div>
  );
}

export default PaginationDemo;
