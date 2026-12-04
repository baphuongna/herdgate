/* Adapted from Affect UI (components/checkbox-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { Checkbox } from "./index";
import "./demo.css";

const topics = [
  { id: "mentions", label: "Mentions", description: "Someone mentions you in a chat or a file" },
  { id: "approvals", label: "Approvals", description: "An agent waits for your OK before it acts" },
  { id: "summary", label: "Weekly summary" },
];

/** The preview from the upstream page: a notification form with select-all, a card row and an error. */
export function CheckboxDemo() {
  const [picked, setPicked] = useState<string[]>(["mentions"]);
  const [copy, setCopy] = useState(true);
  const [agreed, setAgreed] = useState(false);

  return (
    <form className="chk-democ">
      <fieldset className="chk-democ__group">
        <legend>Email me about</legend>
        <Checkbox
          label="Everything"
          checked={picked.length === topics.length}
          indeterminate={picked.length > 0 && picked.length < topics.length}
          onChange={() => setPicked(picked.length === topics.length ? [] : topics.map((topic) => topic.id))}
        />
        <div className="chk-democ__children">
          {topics.map((topic) => (
            <Checkbox
              key={topic.id}
              label={topic.label}
              description={topic.description}
              checked={picked.includes(topic.id)}
              onChange={(event) => setPicked((current) => (
                event.target.checked ? [...current, topic.id] : current.filter((id) => id !== topic.id)
              ))}
            />
          ))}
        </div>
      </fieldset>
      <Checkbox
        variant="card"
        label="Keep a copy of every run"
        description="Inputs and outputs stay for 30 days, so you can replay a run."
        checked={copy}
        onChange={(event) => setCopy(event.target.checked)}
      />
      <Checkbox
        label="I agree to the terms of service"
        checked={agreed}
        onChange={(event) => setAgreed(event.target.checked)}
        error={agreed ? undefined : "Agree to the terms to continue."}
      />
    </form>
  );
}

export default CheckboxDemo;
