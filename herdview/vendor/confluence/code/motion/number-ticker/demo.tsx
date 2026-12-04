/* Adapted from Affect UI (motion/number-ticker demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { NumberTicker } from "./index";
import "./demo.css";

/** Local preview: the revenue card with its +/- controls from the upstream page. */
export function NumberTickerDemo() {
  const [value, setValue] = useState(48240);
  const [delta, setDelta] = useState(12.4);

  return (
    <div className="number-ticker-demo">
      <div className="ntd-card">
        <div className="ntd-head">
          <span className="ntd-label">Revenue</span>
          <span className="ntd-period">This month</span>
        </div>
        <div className="ntd-value">
          <NumberTicker value={value} format={{ style: "currency", currency: "USD", maximumFractionDigits: 0 }} />
        </div>
        <div className="ntd-meta">
          <span className="ntd-delta" data-down={delta < 0 ? "" : undefined}>
            <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
              <path
                d="M6 2.5v7M2.75 5.75 6 2.5l3.25 3.25"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>{delta < 0 ? "−" : "+"}</span>
            <NumberTicker value={Math.abs(delta)} format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }} />
            <span>%</span>
          </span>
          <span className="ntd-vs">vs last month</span>
        </div>
        <div className="ntd-actions">
          <button
            type="button"
            className="ntd-btn"
            aria-label="Decrease revenue"
            onClick={() => {
              setValue((v) => v - 1000);
              setDelta((d) => d - 1.2);
            }}
          >
            −
          </button>
          <button
            type="button"
            className="ntd-btn"
            aria-label="Increase revenue"
            onClick={() => {
              setValue((v) => v + 1000);
              setDelta((d) => d + 1.2);
            }}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

export default NumberTickerDemo;
