"use client";

import { useEffect, useState } from "react";
import { DEFAULT_FAILURE, RootCauseTree, type Cause, type CauseStatus } from ".";

const steps: Record<string, CauseStatus>[] = [
  { stripe: "checking" },
  { stripe: "ruled-out", fixtures: "checking" },
  { stripe: "ruled-out", fixtures: "ruled-out", coupon: "checking" },
  { stripe: "ruled-out", fixtures: "ruled-out", coupon: "checking", amount: "checking" },
  { stripe: "ruled-out", fixtures: "ruled-out", coupon: "checking", amount: "confirmed", total: "checking" },
  { stripe: "ruled-out", fixtures: "ruled-out", coupon: "confirmed", amount: "confirmed", total: "confirmed" },
];

export function RootCauseTreeDemo() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const timer = window.setTimeout(() => setStep(steps.length - 1), 0);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setInterval(() => setStep((current) => (current + 1) % steps.length), 2400);
    return () => window.clearInterval(timer);
  }, []);
  const apply = (cause: Cause): Cause => {
    const status = steps[step][cause.id] ?? "open";
    return { ...cause, status, at: status === "ruled-out" || status === "confirmed" ? cause.at : undefined, children: cause.children?.map(apply) };
  };
  return <div style={{ width: "100%", maxWidth: 680, margin: "auto" }}><RootCauseTree failure={{ ...apply(DEFAULT_FAILURE), detail: DEFAULT_FAILURE.detail }} /></div>;
}
