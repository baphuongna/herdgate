/* Local preview for Hover Card – rebuilt from the upstream Clean preview. */
"use client";

import type { ReactNode } from "react";
import { HoverCard } from "./index";
import "./demo.css";

const delays = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const busyPixels = [false, true, false, true, true, true, true, true, true];
const donePixels = [true, true, true, true, true, true, true, false, true];

function Mark({ pixels, busy }: { pixels: boolean[]; busy?: boolean }) {
  return (
    <span className="hvc-demo__mark" data-busy={busy || undefined} aria-hidden="true">
      {pixels.map((on, i) => <i key={i} data-on={on || undefined} style={{ animationDelay: `${delays[i]}ms` }} />)}
    </span>
  );
}

function AgentPreview({ name, sub, about, status, week, pixels }: { name: string; sub: string; about: string; status: string; week: string; pixels: boolean[] }) {
  return (
    <div className="hvc-demo__preview">
      <div className="hvc-demo__who">
        <span className="hvc-demo__tile"><Mark pixels={pixels} busy /></span>
        <span className="hvc-demo__names">
          <span className="hvc-demo__name">{name}</span>
          <span className="hvc-demo__sub">{sub}</span>
        </span>
      </div>
      <p className="hvc-demo__about">{about}</p>
      <dl className="hvc-demo__facts">
        <div><dt>Status</dt><dd>{status}</dd></div>
        <div><dt>This week</dt><dd>{week}</dd></div>
      </dl>
      <a className="hvc-demo__open" href={`#agents/${name.toLowerCase()}`} onClick={(event) => event.preventDefault()}>
        Open agent
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" color="currentColor" strokeWidth="1.8" stroke="currentColor" aria-hidden="true">
          <path d="M9 6.65032C9 6.65032 15.9383 6.10759 16.9154 7.08463C17.8924 8.06167 17.3496 15 17.3496 15M16.5 7.5L6.5 17.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
        </svg>
      </a>
    </div>
  );
}

function AgentLink({ name, preview, file }: { name: string; preview: ReactNode; file?: boolean }) {
  return (
    <HoverCard width={288} content={preview}>
      <a className={`hvc-demo__link${file ? " hvc-demo__link--file" : ""}`} href={`#${file ? "files" : "agents"}/${name.toLowerCase()}`} onClick={(event) => event.preventDefault()}>
        {name}
      </a>
    </HoverCard>
  );
}

const scout = (
  <AgentPreview
    name="Scout"
    sub="Research agent · claude-sonnet-4.5"
    about="Reads new issues, finds the cause and drafts a fix for the billing team."
    status="Running · 2/3 tasks"
    week="41 runs · $12.40"
    pixels={busyPixels}
  />
);

export function HoverCardDemo() {
  return (
    <div className="hvc-demo">
      <section className="hvc-demo__card" aria-label="Activity">
        <header className="hvc-demo__head"><h3 className="hvc-demo__title">Activity</h3></header>
        <ul className="hvc-demo__feed">
          <li className="hvc-demo__entry">
            <Mark pixels={busyPixels} busy />
            <div className="hvc-demo__text">
              <AgentLink name="Scout" preview={scout} /> opened a fix for{" "}
              <AgentLink name="export.ts" file preview={<div className="hvc-demo__preview"><div className="hvc-demo__who"><span className="hvc-demo__tile" data-kind="code">{`{ }`}</span><span className="hvc-demo__names"><span className="hvc-demo__name">export.ts</span><span className="hvc-demo__line">TypeScript · 42 lines</span></span></div></div>} />
            </div>
            <span className="hvc-demo__when">2m</span>
          </li>
          <li className="hvc-demo__entry">
            <Mark pixels={donePixels} />
            <div className="hvc-demo__text">
              <AgentLink
                name="Ledger"
                preview={
                  <AgentPreview
                    name="Ledger"
                    sub="Bookkeeping agent · gpt-5-mini"
                    about="Checks the weekly numbers and writes the report."
                    status="Done · 1/1 tasks"
                    week="26 runs · $3.80"
                    pixels={donePixels}
                  />
                }
              />{" "}
              finished the weekly report{" "}
              <AgentLink name="cost-report-w45.csv" file preview={<div className="hvc-demo__preview"><div className="hvc-demo__who"><span className="hvc-demo__tile" data-kind="csv">▦</span><span className="hvc-demo__names"><span className="hvc-demo__name">cost-report-w45.csv</span><span className="hvc-demo__line">CSV · 18 rows</span></span></div></div>} />
            </div>
            <span className="hvc-demo__when">14m</span>
          </li>
          <li className="hvc-demo__entry">
            <Mark pixels={busyPixels} busy />
            <div className="hvc-demo__text"><AgentLink name="Scout" preview={scout} /> is drafting replies to 14 support tickets</div>
            <span className="hvc-demo__when">1h</span>
          </li>
        </ul>
      </section>
    </div>
  );
}

export default HoverCardDemo;
