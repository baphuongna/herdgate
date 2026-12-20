/* Local preview rebuilt from the upstream Clean preview's rendered DOM and motion. */
"use client";

import { useEffect, useState } from "react";
import { PermissionRequest, type PermissionDecision } from "./index";
import "./demo.css";

const start = Date.now();

export function PermissionRequestDemo() {
  const [scene, setScene] = useState(0);
  const [decision, setDecision] = useState<PermissionDecision | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setScene((s) => (s + 1) % 3), 5000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    setDecision(scene === 1
      ? { allow: true, scope: "timed", at: start, until: start + 60 * 60_000 }
      : scene === 2
        ? { allow: false, scope: "once", at: start }
        : null);
  }, [scene]);

  return (
    <div className="pr-demo">
      <PermissionRequest
        agent={scene === 2 ? { name: "Sales agent", model: "GPT-6 Sol" } : undefined}
        action={scene === 2 ? "send 40 emails" : undefined}
        reason={scene === 2 ? "The quarterly recap is due today and all 40 recipients approved it." : undefined}
        preview={scene === 2 ? [
          { id: "a", label: "40 recipients in Sales · Q3", meta: "Draft ready" },
          { id: "b", label: "Attaches recap-q3.pdf" },
        ] : undefined}
        previewTitle={scene === 2 ? "What will happen" : undefined}
        decision={decision}
        onDecisionChange={setDecision}
        now={start}
      />
    </div>
  );
}

export default PermissionRequestDemo;
