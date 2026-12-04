"use client";

import { TagInput } from ".";
import "./demo.css";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function TagInputDemo() {
  return (
    <div className="tag-input-demo">
      <form className="tag-input-demo__form" onSubmit={(event) => event.preventDefault()}>
        <TagInput
          label="Invite people"
          defaultValue={["maya@acme.com", "jonas@acme.com"]}
          placeholder="Add more…"
          hint="Paste a whole list – commas, spaces or new lines."
          avatar
          splitOnSpace
          max={10}
          normalize={(tag) => tag.trim().toLowerCase()}
          validate={(tag) => EMAIL.test(tag) ? true : `“${tag}” doesn't look like an email address.`}
        />
        <TagInput
          label="Labels"
          optional
          defaultValue={["Onboarding", "Q4 launch"]}
          placeholder="Add more…"
          hint="Press Enter or a comma after each one."
        />
      </form>
    </div>
  );
}
