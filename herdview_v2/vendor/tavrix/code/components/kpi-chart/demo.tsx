/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./demo.css";

import { KpiChart, type KpiSeries } from "./index";

const labels = ["Mar 3", "Mar 4", "Mar 5", "Mar 6", "Mar 7", "Mar 8", "Mar 9"];
const tooltipLabels = ["Mon, Mar 3", "Tue, Mar 4", "Wed, Mar 5", "Thu, Mar 6", "Fri, Mar 7", "Sat, Mar 8", "Sun, Mar 9"];
const colors = ["#4fb0fe", "#ee3e9e", "#a651f0", "#13b3a0", "#a3a3a3"];
const names = ["Organic", "Paid ads", "Referral", "Email", "Direct"];
const series: KpiSeries[] = [
  [4200, 4700, 3900, 4600, 5400, 5100, 5900],
  [3600, 3300, 4400, 4800, 4000, 4500, 4200],
  [1800, 2300, 2000, 1500, 2400, 2200, 2700],
  [1200, 1100, 1700, 2100, 1600, 1300, 1500],
  [600, 900, 700, 800, 1000, 1400, 1100],
].map((values, i) => ({ label: names[i], color: colors[i], values }));

/** Money-style compact numbers: $600, $6k, $7.9k. */
const money = (n: number) => (n >= 1000 ? `$${+(n / 1000).toFixed(1)}k` : `$${Math.round(n)}`);

export default function KpiChartDemo() {
  return (
    <div className="kpi-demo">
      <KpiChart
        title="Revenue"
        value="$96.4k"
        delta={7900}
        format={money}
        labels={labels}
        tooltipLabels={tooltipLabels}
        series={series}
        footer="Top 5 channels"
      />
    </div>
  );
}
