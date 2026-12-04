/* Preview based on Affect UI's Stat Card Clean example. */
"use client";

import { useState, type KeyboardEvent } from "react";
import { StatCard } from "./index";
import { TrendChart } from "../trend-chart";
import "./demo.css";

const labels = [...Array.from({ length: 21 }, (_, i) => `Feb ${i + 8}`), ...Array.from({ length: 9 }, (_, i) => `Mar ${i + 1}`)];
const days = Array.from({ length: 7 }, (_, i) => `Mar ${i + 3}`);
const stats = [
  { label: "Spend", chartLabel: "Spend", values: [435, 415, 365, 403, 334, 317, 420, 482, 508, 444, 427, 347, 340, 416, 454, 529, 508, 475, 384, 408, 495, 465, 528, 531, 471, 364, 428, 578, 529, 581], week: 2741, month: 13400, change: [16.5, 24.1], format: (n: number) => `$${(n / 1000).toFixed(1)}k`, point: (n: number) => `$${Math.round(n)}` },
  { label: "Tokens", chartLabel: "Tokens", values: [40.3, 36.8, 37.5, 31.8, 31.9, 39, 40.4, 44.6, 40.8, 36.6, 30.1, 33.4, 42.8, 42.6, 49.6, 50.2, 43.7, 31.7, 35.4, 46, 41.1, 46.6, 52.7, 49.1, 34.2, 39.3, 55.8, 48.2, 47.5, 53.6], week: 257.7, month: 1250, change: [8.2, 11.7], format: (n: number) => n >= 1000 ? `${(n / 1000).toFixed(2)}B` : `${n.toFixed(1)}M`, point: (n: number) => `${n.toFixed(1)}M` },
  { label: "Avg. latency", chartLabel: "Latency", values: [1.39, 1.25, .97, 1.02, 1.21, 1.12, 1.28, 1.31, 1.17, .88, 1.02, 1.35, 1.19, 1.26, 1.33, 1.16, .76, .88, 1.28, 1.14, 1.18, 1.35, 1.3, .81, .84, 1.25, 1.11, 1.01, 1.16, 1.24], week: 1.18, month: 1.14, change: [-6.1, -9.4], format: (n: number) => `${n.toFixed(2)}s`, point: (n: number) => `${n.toFixed(2)}s`, lowerIsBetter: true },
  { label: "Error rate", chartLabel: "Errors", values: [.35, .25, .29, .38, .35, .4, .45, .42, .28, .32, .45, .39, .38, .44, .43, .28, .32, .5, .47, .43, .48, .49, .31, .3, .48, .49, .44, .48, .55, .37], week: .35, month: .4, change: [12.3, 0], format: (n: number) => `${n.toFixed(2)}%`, point: (n: number) => `${n.toFixed(2)}%`, lowerIsBetter: true },
];

export default function StatCardDemo() {
  const [period, setPeriod] = useState<7 | 30>(7);
  const [index, setIndex] = useState<number | null>(0);
  function changePeriod(next: 7 | 30) { setPeriod(next); setIndex(0); }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next = event.key === "Home" ? 7 : event.key === "End" ? 30 : period === 7 ? 30 : 7;
      changePeriod(next);
      event.currentTarget.querySelector<HTMLButtonElement>(`[data-period="${next}"]`)?.focus();
    }
  }
  return <div className="stat-demo">
    <div className="stat-demo__bar"><span className="stat-demo__title">Usage</span><div className="stat-demo__seg" role="radiogroup" aria-label="Time period" onKeyDown={onKeyDown}>
      {([7, 30] as const).map((option) => <button key={option} type="button" role="radio" data-period={option} aria-checked={period === option} tabIndex={period === option ? 0 : -1} onClick={() => changePeriod(option)}>{option}D</button>)}
    </div></div>
    <div className="stat-demo__grid">{stats.map((stat) => <StatCard key={stat.label} label={stat.label} value={period === 7 ? stat.week : stat.month} format={stat.format} change={stat.change[period === 7 ? 0 : 1]} changeLabel={period === 7 ? "vs last week" : "vs last month"} lowerIsBetter={stat.lowerIsBetter} onClick={() => {}} chart={<TrendChart variant="sparkline" label={`${stat.chartLabel} per day`} labels={period === 7 ? days : labels} series={[{ label: stat.chartLabel, values: period === 7 ? stat.values.slice(0, 7) : stat.values }]} format={stat.point} zero={false} index={index} onIndexChange={setIndex} />} />)}</div>
  </div>;
}
