/* Adapted from Affect UI (illustrations/glow-keyboard demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { GlowKeyboard } from "./index";
import "./demo.css";

/** Local preview: the typing scene from the upstream page. */
export function GlowKeyboardDemo() {
  return (
    <div className="glow-keyboard-demo">
      <GlowKeyboard />
    </div>
  );
}

export default GlowKeyboardDemo;
