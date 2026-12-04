/* Adapted from Affect UI's Token Budget preview, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./demo.css";
import { useEffect, useState } from "react";
import { TokenBudget, type BudgetRun } from "./index";

const values = [122, 221, 104, 137, 97, 125, 161, 132, 127, 163, 98, 167, 187, 183, 166, 180, 216, 168, 134, 148, 180, 80, 203, 153, 185, 481];
const models = ["opus", "gpt", "haiku", "haiku", "opus", "opus", "haiku", "haiku", "opus", "opus", "haiku", "opus", "opus", "opus", "opus", "opus", "opus", "opus", "haiku", "haiku", "opus", "gpt", "opus", "gpt", "opus", "opus"];
const initialRuns: BudgetRun[] = values.map((tokens, i) => ({ id: i, label: `Run #${4821 + i}`, model: models[i], tokens: tokens * 1000 }));

export function TokenBudgetDemo() {
  const [runs, setRuns] = useState(initialRuns);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRuns((previous) => {
        const id = Number(previous[previous.length - 1].id) + 1;
        return [...previous.slice(1), { id, label: `Run #${4821 + id}`, model: models[id % models.length], tokens: values[id % values.length] * 1000 }];
      });
    }, 3000);
    return () => window.clearInterval(timer);
  }, []);

  return <div className="tbg-demo"><TokenBudget runs={runs} onAction={() => {}} /></div>;
}
