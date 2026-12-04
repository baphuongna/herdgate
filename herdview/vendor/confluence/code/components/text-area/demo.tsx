/* Preview based on Affect UI's Text Area Clean example. */
"use client";

import { useState } from "react";
import { TextArea } from "./index";
import "./demo.css";

const context = "We're Acme, a 40-person B2B company selling scheduling software to clinics in Germany and Austria.\nCommon terms: MRR, churn, onboarding call, practice (= customer).\nAnswer in English unless someone writes in German.";

export default function TextAreaDemo() {
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  return <div className="ta-demo">
    <form className="ta-democ" onSubmit={(event) => event.preventDefault()}>
      <TextArea label="Company context" hint="Added to every chat in this workspace." defaultValue={context} maxLength={2000} counter expandable expandedRows={12} />
      <TextArea label="Note for the reviewer" optional placeholder="What should they look at first?" minRows={2} value={note} hint={sent ? "Sent – thanks!" : "⌘ Enter to send"} onChange={(event) => { setNote(event.target.value); setSent(false); }} onSubmitShortcut={(value) => { if (value.trim()) { setNote(""); setSent(true); } }} />
    </form>
  </div>;
}
