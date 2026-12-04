/* Adapted from Affect UI, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useId } from "react";
import { ToggleGroup } from "./index";
import "./demo.css";

const status = ["Running", "Needs you", "Done", "Failed"].map((label) => ({ value: label, label }));
const grouping = ["Agent", "Model", "Day"].map((label) => ({ value: label, label }));
const formatting = [
  { value: "bold", ariaLabel: "Bold", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 12V5a2 2 0 0 1 2-2h5a4.5 4.5 0 0 1 0 9H5Zm0 0h8a4.5 4.5 0 1 1 0 9H7a2 2 0 0 1-2-2v-7Z" /></svg> },
  { value: "italic", ariaLabel: "Italic", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M10 4h9M5 20h9M15 4 9 20" /></svg> },
  { value: "code", ariaLabel: "Code", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m8 6-6 6 6 6M16 6l6 6-6 6M14 3l-4 18" /></svg> },
  { value: "list", ariaLabel: "List", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M8 5.5h12M8 12h12M8 18.5h12M3.5 5.5h.1M3.5 12h.1M3.5 18.5h.1" /></svg> },
];

export function ToggleGroupDemo() {
  const id = useId();
  return <div className="tgl-demo"><div className="tgl-demo__card">
    <div className="tgl-demo__row"><span className="tgl-demo__label" id={`${id}-status`}>Show runs</span><ToggleGroup aria-labelledby={`${id}-status`} items={status} defaultValue={["Running", "Needs you"]} /></div>
    <div className="tgl-demo__row"><span className="tgl-demo__label" id={`${id}-format`}>Prompt formatting</span><ToggleGroup aria-labelledby={`${id}-format`} items={formatting} variant="tray" size="sm" defaultValue={["bold"]} /></div>
    <div className="tgl-demo__row"><span className="tgl-demo__label" id={`${id}-group`}>Group by <span>· press again for none</span></span><ToggleGroup aria-labelledby={`${id}-group`} type="single" items={grouping} size="sm" defaultValue="Agent" /></div>
  </div></div>;
}
