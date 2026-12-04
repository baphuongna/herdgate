/* Copied from Affect UI (components/form-field demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { FormField } from "./index";
import "./demo.css";

const models = ["Claude Sonnet", "Claude Opus", "Claude Haiku"];

/**
 * The upstream form: a required name with a count, a model with a hint, a budget
 * that swaps its hint for an error as you type (that swap is the animation), and
 * an optional brief with its own count.
 */
export function FormFieldDemo() {
  const [name, setName] = useState("Release notes writer");
  const [budget, setBudget] = useState("140");
  const [brief, setBrief] = useState("Summarise merged pull requests for the changelog.");

  const amount = Number(budget);
  const error =
    budget.trim() === ""
      ? "Enter an amount."
      : !Number.isFinite(amount) || amount < 0
        ? "Use a number, like 40."
        : amount > 100
          ? "Your plan allows up to $100 per run."
          : undefined;

  return (
    <div className="fld-demo">
      <div className="fld-demo__tray">
        <form className="fld-demo__card" onSubmit={(event) => event.preventDefault()} noValidate>
          <FormField label="Agent name" required counter={`${name.length}/40`}>
            <input className="fld-demo__input" value={name} maxLength={40} onChange={(event) => setName(event.target.value)} />
          </FormField>

          <FormField label="Model" hint="Opus thinks longer and costs more.">
            <select className="fld-demo__input fld-demo__select" defaultValue={models[0]}>
              {models.map((model) => <option key={model}>{model}</option>)}
            </select>
          </FormField>

          <FormField label="Budget per run" hint="In US dollars – the run stops once it's spent." error={error}>
            <input className="fld-demo__input" inputMode="decimal" value={budget} onChange={(event) => setBudget(event.target.value)} />
          </FormField>

          <FormField label="Brief" optional counter={`${brief.length}/280`}>
            <textarea className="fld-demo__input fld-demo__area" rows={2} value={brief} maxLength={280} onChange={(event) => setBrief(event.target.value)} />
          </FormField>
        </form>
      </div>
    </div>
  );
}

export default FormFieldDemo;
