// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for chat-composer.
import * as React from "react";
import "./index.css";

function Icon({ d, w = 1.6, children }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {children || <path d={d} stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

function ApprovalIcon() {
  return (
    <svg viewBox="0 0 68.155 68.155" fill="none" aria-hidden="true">
      <path d="M52.5305 32.6557V24.8463C52.5305 22.1016 54.7555 19.8766 57.5001 19.8766C60.2448 19.8766 62.4698 22.1016 62.4698 24.8463V42.027C62.4698 53.3194 53.3154 62.4735 42.0233 62.4735H34.2388M22.7127 39.7552L15.94 31.8537C14.8314 30.5602 13.2129 29.8159 11.5094 29.8159H11.1235C8.11379 29.8159 5.67395 32.2558 5.67395 35.2655C5.67395 36.3412 5.99241 37.393 6.58919 38.2881L16.4118 53.0221C20.3482 58.9269 26.9753 62.4735 34.0719 62.4735" stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M52.534 24.1378V16.3284C52.534 13.5837 50.3091 11.3588 47.5644 11.3588C44.8197 11.3588 42.594 13.5837 42.594 16.3284V27.1098" stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" fill="#4FB0FE" />
    </svg>
  );
}

function Logo({ kind }) {
  const color = { gmail: "#EA4335", notion: "#111111", figma: "#A259FF" }[kind];
  return (
    <span className="ui-ccc__logo">
      <svg viewBox="0 0 20 20" width="12" height="12" aria-hidden="true" fill={color}>
        {kind === "gmail" ? <path d="M2 5.5 10 12l8-6.5V16H2V5.5Z" /> :
         kind === "notion" ? <path d="M4 3h12v14H4V3Zm3 3v8h2V9l3 5h2V6h-2v5l-3-5H7Z" /> :
         <><circle cx="7" cy="5" r="2.4" /><circle cx="13" cy="5" r="2.4" /><circle cx="7" cy="11" r="2.4" /><circle cx="13" cy="11" r="2.4" /><rect x="10" y="11" width="2.4" height="6" rx="1.2" /></>}
      </svg>
    </span>
  );
}

export const ChatComposerDemo = function ChatComposerDemo() {
  const [value, setValue] = React.useState("");
  const [approval, setApproval] = React.useState(true);
  const [modelOpen, setModelOpen] = React.useState(false);
  return (
    <div className="chat-composer-demo">
      <div className="ui-ccc" data-tray="on">
        <section className="ui-ccc__body" data-recording="false" aria-label="Message composer" style={{ "--ui-ccc-lines": "2" }}>
          <div className="ui-ccc__write">
            <div className="ui-ccc__field">
              <textarea className="ui-ccc__message" placeholder="Start by typing..." aria-label="Message" spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)} />
              <div className="ui-ccc__draft"><span className="ui-ccc__heard" /></div>
            </div>
            <div className="ui-ccc__tools">
              <div className="ui-ccc__group">
                <button type="button" className="ui-ccc__icon-btn" aria-label="Add"><Icon d="M12 5v14M5 12h14" /></button>
                <button type="button" className="ui-ccc__approval" aria-pressed={approval} onClick={() => setApproval((v) => !v)}>
                  <span className="ui-ccc__approval-icon" aria-hidden="true"><ApprovalIcon /></span>
                  <span className="ui-ccc__approval-text">Request approval</span>
                </button>
              </div>
              <div className="ui-ccc__swap">
                <div className="ui-ccc__group ui-ccc__group--end">
                  <button type="button" className="ui-ccc__model" aria-expanded={modelOpen} onClick={() => setModelOpen((v) => !v)}>
                    <span className="ui-ccc__model-name">Auto</span>
                    <span className="ui-ccc__chevron" aria-hidden="true"><Icon d="M18 9 12 15 6 9" /></span>
                  </button>
                  {modelOpen && (
                    <div className="ui-ccc__menu" data-open="">
                      <div className="ui-ccc__menu-panel">
                        <span className="ui-ccc__menu-fill" />
                        <div className="ui-ccc__menu-section">
                          <span className="ui-ccc__menu-title">Model</span>
                          {["Auto", "Claude Sonnet 5.5", "GPT-5.5"].map((m) => (
                            <div className="ui-ccc__option" key={m}>
                              <span className="ui-ccc__option-text"><span className="ui-ccc__option-name">{m}</span></span>
                              {m === "Auto" && <span className="ui-ccc__option-check" />}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  <button type="button" className="ui-ccc__icon-btn" aria-label="Voice input">
                    <Icon d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm-7-3a7 7 0 0 0 14 0M12 19v3" />
                  </button>
                  <button type="button" className="ui-ccc__send" aria-label="Send message" disabled={!value}>
                    <Icon d="M12 19V5m-6 6 6-6 6 6" w={2} />
                  </button>
                </div>
                <div className="ui-ccc__group ui-ccc__group--end ui-ccc__group--voice">
                  <button type="button" className="ui-ccc__button" aria-label="Discard recording"><Icon d="M18 6 6.00081 17.9992M17.9992 18 6 6.00085" /></button>
                  <button type="button" className="ui-ccc__send" aria-label="Use recording"><Icon d="M5 14L8.5 17.5L19 6.5" w={2} /></button>
                </div>
              </div>
            </div>
          </div>
        </section>
        <div className="ui-ccc__foot">
          <button type="button" className="ui-ccc__row ui-ccc__row--folder">
            <span className="ui-ccc__folder"><FolderIcon /></span>
            <span className="ui-ccc__row-label">Work in a folder</span>
          </button>
          <button type="button" className="ui-ccc__row ui-ccc__row--apps">
            <span className="ui-ccc__logos"><Logo kind="gmail" /><Logo kind="notion" /><Logo kind="figma" /></span>
            <span className="ui-ccc__row-label">Connect apps</span>
          </button>
        </div>
        <p className="ui-ccc__sr-only" />
      </div>
    </div>
  );
};
export default ChatComposerDemo;
