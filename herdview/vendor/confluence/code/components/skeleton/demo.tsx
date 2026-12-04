/* Adapted from Affect UI, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { Loading, Skeleton } from "./index";
import "./demo.css";

const runs = [
  { title: "Summarize competitor pricing pages", meta: "Research agent · 14 sources", time: "2m", widths: [212, 136], color: "rgba(0, 96, 226, .78)", mark: "111010101" },
  { title: "Triage new support tickets", meta: "Support agent · 23 tickets", time: "8m", widths: [164, 124], color: "rgba(166, 81, 240, .85)", mark: "000101111" },
  { title: "Review pull request #482", meta: "Code agent · 6 files", time: "21m", widths: [176, 104], color: "rgba(19, 179, 160, .9)", mark: "010111101" },
  { title: "Draft the weekly product digest", meta: "Writer agent · 1 draft", time: "1h", widths: [196, 112], color: "rgba(242, 138, 46, .9)", mark: "010101111" },
  { title: "Sync CRM contacts", meta: "Ops agent · 312 records", time: "3h", widths: [128, 128], color: "rgba(95, 200, 138, .95)", mark: "111010101" },
];

export function SkeletonDemo() {
  const [loading, setLoading] = useState(true);
  return (
    <div className="skd-demo">
      <section className="skd-democ" aria-label="Recent runs">
        <header className="skd-democ__head">
          <h3>Recent runs</h3>
          <div className="skd-toggle" role="group" aria-label="Preview state">
            <button className="skd-toggle__opt" type="button" aria-pressed={!loading} onClick={() => setLoading(false)}>Data</button>
            <button className="skd-toggle__opt" type="button" aria-pressed={loading} onClick={() => setLoading(true)}>Loading</button>
          </div>
        </header>
        {loading ? (
          <Loading className="skd-list" label="Loading runs">
            {runs.map((run) => (
              <div className="skd-row" key={run.title}>
                <Skeleton className="skd-row__mark" width={16} height={16} radius={4} />
                <span className="skd-row__text">
                  <span className="skd-row__title"><Skeleton line width={run.widths[0]} height={10} /></span>
                  <span className="skd-row__meta"><Skeleton line width={run.widths[1]} height={8} /></span>
                </span>
                <span className="skd-row__time"><Skeleton line width={20} height={8} /></span>
              </div>
            ))}
          </Loading>
        ) : (
          <div className="skd-list">
            {runs.map((run) => (
              <div className="skd-row" key={run.title}>
                <span className="skd-row__mark"><span className="skd-mark" aria-hidden="true" style={{ color: run.color }}>{[...run.mark].map((on, i) => <i key={i} data-on={on === "1" || undefined} />)}</span></span>
                <span className="skd-row__text"><span className="skd-row__title">{run.title}</span><span className="skd-row__meta">{run.meta}</span></span>
                <span className="skd-row__time">{run.time}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
