/* Adapted from Affect UI (motion/text-reveal demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { TextReveal } from "./index";
import "./demo.css";

/** Local preview: the heading, paragraph and replay button from the upstream page. */
export function TextRevealDemo() {
  const [key, setKey] = useState(0);

  return (
    <div className="text-reveal-demo">
      <div className="text-reveal-demo__copy">
        <TextReveal
          key={`title-${key}`}
          as="h2"
          className="text-reveal-demo__title"
          text="Words that arrive one at a time."
        />
        <TextReveal
          key={`body-${key}`}
          as="p"
          className="text-reveal-demo__body"
          text="Each word fades in out of a soft blur and rises into place, so a sentence reads like it is being spoken."
          stagger={22}
          delay={260}
        />
      </div>
      <button type="button" className="text-reveal-demo__replay" onClick={() => setKey((k) => k + 1)}>
        Replay
      </button>
    </div>
  );
}

export default TextRevealDemo;
