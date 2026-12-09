/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { ChatComposer } from "./index";
import "./demo.css";

/* Upstream's preview: the composer with its defaults, nothing plays by itself */
export default function ChatComposerDemo() {
  return (
    <div className="chat-composer-demo" onClick={(event) => event.stopPropagation()}>
      <ChatComposer />
    </div>
  );
}
