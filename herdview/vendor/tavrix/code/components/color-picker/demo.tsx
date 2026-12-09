/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useState, type CSSProperties } from "react";
import { ColorPicker, type ColorPreset } from "./index";
import "./demo.css";

const PRESETS: ColorPreset[] = [
  { value: "#0190fe", label: "Blue" },
  { value: "#14b3f0", label: "Cyan" },
  { value: "#13b3a0", label: "Teal" },
  { value: "#5fc88a", label: "Green" },
  { value: "#e8b000", label: "Amber" },
  { value: "#f28a2e", label: "Orange" },
  { value: "#ee3e9e", label: "Pink" },
  { value: "#a651f0", label: "Purple" },
];

const PIXELS = [true, true, true, false, true, false, true, false, true];
const Mark = () => (
  <span className="clp-demo__mark" aria-hidden="true">
    {PIXELS.map((on, i) => <i key={i} data-on={on ? "" : undefined} />)}
  </span>
);

/** The preview from the upstream page: an agent card whose color is picked above the button. */
export function ColorPickerDemo({ thumbnail = false }: { thumbnail?: boolean }) {
  const [color, setColor] = useState("#a651f0");

  return (
    <div className="clp-demo" style={{ "--clp-demo-agent": color } as CSSProperties}>
      <section className="clp-demo__card" aria-label="Research agent">
        <div className="clp-demo__row">
          <Mark />
          <span className="clp-demo__text">
            <span className="clp-demo__name">Research agent</span>
            <span className="clp-demo__meta">Its color on runs, mentions and the board</span>
          </span>
          <ColorPicker
            label="Agent color"
            value={color}
            onValueChange={setColor}
            align="end"
            side="top"
            defaultOpen={!thumbnail}
            presets={PRESETS}
          />
        </div>
        <div className="clp-demo__foot">
          <Mark />
          <span className="clp-demo__line"><b>Research agent</b> finished “Competitor pricing”</span>
          <span className="clp-demo__time">2m</span>
        </div>
      </section>
    </div>
  );
}

export default ColorPickerDemo;
