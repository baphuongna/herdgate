/* Adapted from Affect UI (components/number-input demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { NumberInput } from "./index";
import "./demo.css";

const money = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
const decimal = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

export default function NumberInputDemo() {
  const [tokens, setTokens] = useState<number | null>(32000);
  const [budget, setBudget] = useState<number | null>(25);

  return (
    <div className="nmi-demo">
      <form className="nmi-democ" onSubmit={(event) => event.preventDefault()}>
        <NumberInput
          label="Max tokens per run"
          unit="tokens"
          value={tokens}
          onValueChange={setTokens}
          min={1000}
          max={200000}
          step={1000}
          locale="en-US"
          hint="The answer stops here – Page Up adds 10,000."
        />
        <NumberInput
          label="Budget per run"
          prefix="$"
          value={budget}
          onValueChange={setBudget}
          min={0}
          max={100}
          step={5}
          locale="en-US"
          formatOptions={money}
          hint={budget === null ? "No limit – runs until done." : "Your plan allows up to $100."}
        />
        <div className="nmi-democ__row">
          <NumberInput label="Parallel agents" defaultValue={3} min={1} max={8} hint="Up to 8" />
          <NumberInput label="Temperature" defaultValue={0.7} min={0} max={2} step={0.1} locale="en-US" formatOptions={decimal} hint="0 to 2" />
        </div>
      </form>
    </div>
  );
}
