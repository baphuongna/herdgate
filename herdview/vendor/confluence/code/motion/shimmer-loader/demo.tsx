/* Adapted from Affect UI (motion/shimmer-loader demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useState } from "react";
import { ShimmerText, Skeleton } from "./index";
import "./demo.css";

/** Local preview: the loading card that resolves into a summary. */
export function ShimmerLoaderDemo() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => setLoading(false), 2400);
    return () => window.clearTimeout(timer);
  }, [loading]);

  return (
    <div className="shimmer-loader-demo">
      <div className="shd-top">
        <ShimmerText className="shd-label" duration={2}>
          Generating summary…
        </ShimmerText>
        <button type="button" className="shd-btn" onClick={() => setLoading(true)}>
          Reload
        </button>
      </div>
      <div className="shd-card" aria-busy={loading}>
        {loading ? (
          <div className="shd-loading">
            <div className="shd-row">
              <Skeleton width={36} height={36} radius="50%" />
              <div className="shd-meta">
                <Skeleton width={96} height={10} radius={5} />
                <Skeleton width={64} height={8} radius={4} />
              </div>
            </div>
            <div className="shd-lines">
              <Skeleton height={10} radius={5} />
              <Skeleton width="72%" height={10} radius={5} />
            </div>
            <div className="shd-tiles">
              <Skeleton height={56} radius={10} />
              <Skeleton height={56} radius={10} />
              <Skeleton height={56} radius={10} />
            </div>
          </div>
        ) : (
          <div className="shd-loaded">
            <div className="shd-row">
              <span className="shd-avatar">MC</span>
              <div className="shd-meta">
                <span className="shd-name">Maya Chen</span>
                <span className="shd-sub">Product design · 2h</span>
              </div>
            </div>
            <p className="shd-text">New onboarding flow is live – activation is up 18% in the first week.</p>
            <div className="shd-tiles">
              <span className="shd-tile" style={{ background: "linear-gradient(135deg, #ffd6a8, #ff9f6b)" }} />
              <span className="shd-tile" style={{ background: "linear-gradient(135deg, #c7d7ff, #8aa7ff)" }} />
              <span className="shd-tile" style={{ background: "linear-gradient(135deg, #cdeccf, #7fcf9a)" }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ShimmerLoaderDemo;
