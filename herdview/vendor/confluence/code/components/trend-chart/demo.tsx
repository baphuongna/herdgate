"use client";

import { useState } from "react";
import { TrendChart } from ".";
import { month, week } from "./demo-data";
import "./demo.css";

export default function TrendChartDemo() {
  const [variant, setVariant] = useState<"line" | "area" | "bar">("area");
  const [range, setRange] = useState<"7D" | "30D">("7D");
  const [index, setIndex] = useState<number | null>(0);
  const data = range === "7D" ? week : month;
  const labels = data.map(([date]) => date.slice(5));
  const tooltipLabels = data.map(([date]) => date);
  const chartProps = { labels, tooltipLabels, index, onIndexChange: setIndex };
  const charts = [
    { title: "Tokens", value: range === "7D" ? "257.7M" : "1.3B", column: 3, format: (n: number) => `${n}M` },
    { title: "Requests", value: range === "7D" ? "144.6k" : "740.4k", column: 4, format: (n: number) => `${n}k` },
    { title: "Cost per 1k requests", value: range === "7D" ? "$18.60" : "$18.07", column: 5, format: (n: number) => `$${n.toFixed(2)}` },
  ] as const;

  return (
    <div className="trd-demo">
      <section className="trd-demo__card">
        <header className="trd-demo__head">
          <div><h3 className="trd-demo__title">AI spend</h3><p className="trd-demo__value">{range === "7D" ? "$2.7k" : "$13.4k"}<span className="trd-demo__delta">{range === "7D" ? "+16.5%" : "+24.6%"}</span></p></div>
          <div className="trd-demo__switches">
            <div className="trd-demo__seg" role="radiogroup" aria-label="Chart type">
              {(["line", "area", "bar"] as const).map((type) => <button key={type} type="button" role="radio" aria-checked={variant === type} onClick={() => setVariant(type)}>{type[0].toUpperCase() + type.slice(1)}</button>)}
            </div>
            <div className="trd-demo__seg" role="radiogroup" aria-label="Range">
              {(["7D", "30D"] as const).map((option) => <button key={option} type="button" role="radio" aria-checked={range === option} onClick={() => { setRange(option); setIndex(0); }}>{option}</button>)}
            </div>
          </div>
        </header>
        <TrendChart {...chartProps} label="AI spend per day" variant={variant} series={[
          { label: "This period", values: data.map((row) => row[1]), color: "var(--aui-blue, #0190fe)" },
          { label: "Last period", values: data.map((row) => row[2]), color: "var(--ui-trc-soft)", previous: true },
        ]} />
      </section>
      <div className="trd-demo__row">
        {charts.map((chart) => <section key={chart.title} className="trd-demo__card trd-demo__card--small">
          <h4 className="trd-demo__small-title">{chart.title}</h4><p className="trd-demo__small-value">{chart.value}</p>
          <TrendChart {...chartProps} tooltipLabels={labels} label={`${chart.title} per day`} variant="sparkline" zero={false} format={chart.format} series={[{ label: chart.title, values: data.map((row) => row[chart.column]) }]} />
        </section>)}
      </div>
    </div>
  );
}
