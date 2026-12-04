/* Adapted from Affect UI (components/message-actions demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, useState } from "react";
import { MessageActions, MessageText } from "./index";
import "./demo.css";

const ANSWERS = [
  "Version 2.4 adds shared workspaces, cuts sync time in half and fixes the export bug on Windows.",
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.",
  "In short: teams can now share a workspace, syncing takes half as long and Windows exports are fixed.",
];

export function MessageActionsDemo() {
  const root = useRef<HTMLDivElement>(null);
  const [cycle, setCycle] = useState(0);
  const [versions, setVersions] = useState(1);
  const [version, setVersion] = useState(0);
  const [writing, setWriting] = useState(false);
  const [stopped, setStopped] = useState(false);
  const stoppedRef = useRef(false);

  useEffect(() => setVersion(versions - 1), [versions]);

  const regenerate = () => {
    if (writing) return;
    setWriting(true);
    window.setTimeout(() => {
      setWriting(false);
      setVersions((v) => Math.min(ANSWERS.length, v + 1));
    }, 1000);
  };

  // The preview plays itself until someone touches it: copy, feedback, regenerate, version switch, repeat.
  useEffect(() => {
    const click = (selector: string) => () => root.current?.querySelector<HTMLElement>(selector)?.click();
    const steps: [number, () => void][] = [
      [700, click(".ui-mac__btn--copy")],
      [1000, click(".ui-mac__btn--down")],
      [700, click(".ui-mac__chip:nth-child(2)")],
      [900, click(".ui-mac__send")],
      [2600, click(".ui-mac__btn--regenerate")],
      [2800, click(".ui-mac__step[data-dir='prev']")],
      [2000, click(".ui-mac__step[data-dir='next']")],
      [3000, () => { setVersions(1); setVersion(0); setCycle((n) => n + 1); }],
    ];
    let step = 0;
    let timer = 0;
    const run = () => {
      if (stoppedRef.current || step >= steps.length) return;
      timer = window.setTimeout(() => {
        if (stoppedRef.current) return;
        steps[step][1]();
        step += 1;
        run();
      }, steps[step][0]);
    };
    run();
    return () => window.clearTimeout(timer);
  }, [cycle]);

  const stop = () => {
    stoppedRef.current = true;
    setStopped(true);
  };

  return (
    <div ref={root} className="ma-demo ma-demo--clean" onPointerEnter={stop} onPointerDownCapture={stop} onKeyDownCapture={stop} onFocusCapture={stop}>
      <div className="mac-demo__card" data-ui-message="">
        <div className="mac-demo__body">
          <p className="mac-demo__ask">Summarize the 2.4 release notes in one sentence.</p>
          <div className="mac-demo__who"><span className="mac-demo__dot" aria-hidden="true" />Sonnet 5.5</div>
          <div className="mac-demo__answer" data-writing={writing ? "" : undefined}>
            <MessageText version={version}>{ANSWERS[version]}</MessageText>
          </div>
        </div>
        <div className="mac-demo__foot">
          <MessageActions
            key={cycle}
            text={stopped ? ANSWERS[version] : undefined}
            versions={versions}
            version={version}
            onVersionChange={setVersion}
            onRegenerate={regenerate}
            regenerating={writing}
          />
        </div>
      </div>
    </div>
  );
}

export default MessageActionsDemo;
