"use client";
import { useState } from "react";

const labels = ["Account", "Workspace", "Review"];

export function StepperForm({ onSubmit }: { onSubmit?: (values: Record<string, string>) => void }) {
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState(false);
  const [values, setValues] = useState({ name: "", email: "", workspace: "" });
  const [done, setDone] = useState(false);
  const key = step === 0 ? "name" : step === 1 ? "workspace" : "email";
  const invalid = !values[key].trim();
  const next = (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (invalid) return;
    if (step === labels.length - 1) { setDone(true); onSubmit?.(values); }
    else { setStep(step + 1); setTouched(false); }
  };
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center gap-1.5">
        {labels.map((label, i) => (
          <div key={label} className="flex flex-1 items-center gap-1.5">
            <span className={"grid size-5 shrink-0 place-items-center rounded-full text-[10px] " + (i < step || done ? "bg-primary text-shell" : i === step ? "border border-primary text-primary" : "bg-raised text-muted")}>{i < step || done ? "✓" : i + 1}</span>
            <span className={i === step && !done ? "text-ink" : "text-muted"}>{label}</span>
          </div>
        ))}
      </div>
      {done ? (
        <div className="mt-5 grid place-items-center gap-2 py-6 text-center">
          <span className="grid size-9 place-items-center rounded-full bg-primary text-lg text-shell">✓</span>
          <p className="font-medium">You’re all set</p>
          <p className="text-muted">Workspace {values.workspace} is ready.</p>
          <button type="button" onClick={() => { setStep(0); setDone(false); setValues({ name: "", email: "", workspace: "" }); }} className="mt-2 rounded-md border border-line px-2.5 py-1 text-muted hover:text-ink">Start over</button>
        </div>
      ) : (
        <form onSubmit={next} className="mt-5">
          <label className="block text-muted">{step === 0 ? "Your name" : step === 1 ? "Workspace name" : "Work email"}</label>
          <input value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} placeholder={step === 0 ? "Jamie Park" : step === 1 ? "Acme Studio" : "jamie@acme.com"} className={"mt-1.5 w-full rounded-lg border bg-canvas px-3 py-2 text-ink outline-none " + (touched && invalid ? "border-red-400" : "border-line focus:border-primary")} />
          {touched && invalid && <p className="mt-1 text-[11px] text-red-400">This field is required.</p>}
          <div className="mt-5 flex justify-between">
            <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className="rounded-md px-2 py-1 text-muted disabled:opacity-40 hover:text-ink">Back</button>
            <button type="submit" className="rounded-full bg-ink px-3 py-1.5 font-medium text-shell">{step === labels.length - 1 ? "Finish" : "Continue"}</button>
          </div>
        </form>
      )}
    </div>
  );
}
