/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useState } from "react";
import { GradientText } from "./index";
import "./demo.css";

/** Local preview: the headline from the upstream page, with its Replay button. */
export function GradientTextDemo() {
  const [key, setKey] = useState(0);
  return (
    <div className="gradient-text-demo">
      <h2 className="gradient-text-demo__title">
        Interfaces people actually <GradientText key={key}>feel.</GradientText>
      </h2>
      <button type="button" className="gradient-text-demo__replay" onClick={() => setKey((value) => value + 1)}>
        Replay
      </button>
    </div>
  );
}

export default GradientTextDemo;
