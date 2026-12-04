/* Adapted from Affect UI (components/kbd demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { Kbd, type KbdPlatform } from "./index";
import "./demo.css";

const shortcuts: { action: string; keys: string[] }[] = [
  { action: "Search runs and files", keys: ["mod", "K"] },
  { action: "New task", keys: ["C"] },
  { action: "Run the agent", keys: ["mod", "enter"] },
  { action: "Stop the run", keys: ["mod", "."] },
  { action: "Approve and continue", keys: ["mod", "shift", "A"] },
  { action: "Close the panel", keys: ["esc"] },
];

export function KbdDemo() {
  const [os, setOs] = useState<KbdPlatform>("other");

  return (
    <div className="kbd-demo">
      <div className="kbd-demo__card">
        <div className="kbd-demo__head">
          <span className="kbd-demo__title">Keyboard shortcuts</span>
          <div className="kbd-demo__os" role="group" aria-label="Keyboard">
            <button type="button" aria-pressed={os === "mac"} onClick={() => setOs("mac")}>macOS</button>
            <button type="button" aria-pressed={os === "other"} onClick={() => setOs("other")}>Windows</button>
          </div>
        </div>
        <ul className="kbd-demo__list">
          {shortcuts.map(({ action, keys }) => (
            <li className="kbd-demo__row" key={action}>
              <span className="kbd-demo__action">{action}</span>
              <Kbd keys={keys} size="md" platform={os} />
            </li>
          ))}
        </ul>
        <p className="kbd-demo__foot">Press <Kbd keys="?" size="sm" platform={os} /> anytime to open this list</p>
      </div>
    </div>
  );
}

export default KbdDemo;
