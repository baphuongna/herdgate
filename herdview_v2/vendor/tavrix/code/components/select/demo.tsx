"use client";

import { useState } from "react";
import { Select, type SelectOption } from ".";

const roles = [
  ["Design", "M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"],
  ["Engineering", "m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"],
  ["Product", "M4 19V9M10 19V5M16 19v-7M21 19H3"],
  ["Founder", "M12 3c3 2 5 5.5 5 9.5L15 15H9l-2-2.5C7 8.5 9 5 12 3ZM9 15l-2 4 3-1M15 15l2 4-3-1M12 9.5v.01"],
  ["Something else", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 3.6-6 8-6s8 2 8 6"],
].map(([label, path]) => ({ value: label, label, icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg> }));

const models: SelectOption[] = [
  { value: "auto", label: "Auto", description: "Picks the model for each message" },
  { value: "opus", label: "Claude Opus 5.5", description: "Best for hard, long questions" },
  { value: "sonnet", label: "Claude Sonnet 5.5", description: "Fast and strong for most work" },
  { value: "haiku", label: "Claude Haiku 5.5", description: "Quickest, for short answers" },
  { value: "custom", label: "Your own model", description: "Add an endpoint in Models first", disabled: true },
];

const zones = [
  "Pacific Time – Los Angeles", "Mountain Time – Denver", "Central Time – Chicago", "Eastern Time – New York",
  "Brasília Time – São Paulo", "Greenwich Time – London", "Central European Time – Berlin", "Central European Time – Warsaw",
  "Eastern European Time – Athens", "Gulf Time – Dubai", "India Time – Mumbai", "China Time – Shanghai",
  "Japan Time – Tokyo", "Australian Eastern Time – Sydney",
].map((label) => ({ value: label, label }));

export function SelectDemo() {
  const [zone, setZone] = useState<string | null>(null);
  return (
    <form style={{ display: "grid", gap: 18, width: "100%", maxWidth: 360, padding: 20, boxSizing: "border-box" }} onSubmit={(event) => event.preventDefault()}>
      <Select label="Role" options={roles} defaultValue="Design" hint="Helps tailor suggestions to your work." />
      <Select label="Default model" options={models} defaultValue="auto" />
      <Select label="Time zone" options={zones} value={zone} onChange={setZone} placeholder="Choose a time zone" error={zone ? undefined : "Pick one, so reminders arrive on time."} />
    </form>
  );
}
