/* Adapted from Affect UI (components/button-clean), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./index";
import "./demo.css";

const glyph = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const Plus = () => <svg {...glyph}><path d="M12 4v16M20 12H4" /></svg>;
const ArrowRight = () => <svg {...glyph}><path d="M18.5 12H5" /><path d="M13 18s6-4.42 6-6-6-6-6-6" /></svg>;
const Dots = () => <svg {...glyph} strokeWidth={2.5}><path d="M6 12h.01M12 12h.01M18 12h.01" /></svg>;
const Trash = () => (
  <svg {...glyph}>
    <path d="m19.5 5.5-.62 10.03c-.16 2.56-.24 3.84-.88 4.76a4 4 0 0 1-1.2 1.13C15.84 22 14.56 22 12 22s-3.86 0-4.82-.59a4 4 0 0 1-1.2-1.13c-.64-.92-.72-2.2-.88-4.76L4.5 5.5" />
    <path d="M3 5.5h18M16.06 5.5l-.69-1.41c-.45-.94-.68-1.4-1.07-1.7a2 2 0 0 0-.27-.17C13.6 2 13.07 2 12.03 2c-1.06 0-1.6 0-2.04.23a2 2 0 0 0-.27.18c-.4.3-.62.79-1.06 1.76L8.05 5.5M9.5 16.5v-6M14.5 16.5v-6" />
  </svg>
);
const CopyIcon = () => (
  <svg {...glyph}>
    <path d="M7.5 14.5c0-3.3 0-4.95 1.03-5.97C9.55 7.5 11.2 7.5 14.5 7.5s4.95 0 5.97 1.03c1.03 1.02 1.03 2.67 1.03 5.97s0 4.95-1.03 5.97c-1.02 1.03-2.67 1.03-5.97 1.03s-4.95 0-5.97-1.03C7.5 19.45 7.5 17.8 7.5 14.5Z" />
    <path d="M7.5 16.5c-1.4 0-2.1 0-2.66-.2a3 3 0 0 1-2.14-2.14c-.2-.57-.2-1.27-.2-2.66v-2c0-3.3 0-4.95 1.03-5.97C4.55 2.5 6.2 2.5 9.5 2.5h2c1.4 0 2.1 0 2.66.2a3 3 0 0 1 2.14 2.14c.2.57.2 1.27.2 2.66" />
  </svg>
);
const Check = () => <svg {...glyph}><path d="M5 14l3.5 3.5L19 6.5" /></svg>;
const Upload = () => (
  <svg {...glyph}>
    <path d="M16.5 7.5S13.19 3 12 3 7.5 7.5 7.5 7.5M12 4v11" />
    <path d="M3 16.5v1.5A3 3 0 0 0 6 21h12a3 3 0 0 0 3-3v-1.5" />
  </svg>
);

/** The preview from the upstream page: three rows of buttons with working feedback. */
export default function ButtonDemo() {
  const root = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    // Slots keep their width while a swapped label morphs, as on the upstream page.
    const measure = () => root.current?.querySelectorAll<HTMLElement>(".btn-demo__slot").forEach((slot) => {
      const button = slot.querySelector("button");
      if (button) slot.style.minWidth = `${button.getBoundingClientRect().width}px`;
    });
    measure();
    document.fonts?.ready.then(measure);
  }, []);

  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
  const copy = () => {
    setCopied(true);
    later(() => setCopied(false), 1000);
  };
  const upload = () => {
    setUploading(true);
    setStatus("Uploading…");
    later(() => { setUploading(false); setUploaded(true); setStatus("Upload complete"); }, 1500);
  };

  return (
    <div ref={root} className="btn-demo">
      <div className="btn-demo__showcase">
        <section>
          <h4 className="btn-demo__label">Styles</h4>
          <div className="btn-demo__row">
            <span className="btn-demo__slot"><Button>Save changes</Button></span>
            <span className="btn-demo__slot"><Button variant="secondary">Secondary</Button></span>
            <span className="btn-demo__slot"><Button variant="ghost">Ghost</Button></span>
            <span className="btn-demo__slot"><Button variant="destructive" icon={<Trash />}>Delete</Button></span>
          </div>
        </section>
        <section>
          <h4 className="btn-demo__label">Icons and sizes</h4>
          <div className="btn-demo__row">
            <span className="btn-demo__slot"><Button variant="secondary" size="sm" icon={<Plus />}>Add item</Button></span>
            <span className="btn-demo__slot"><Button iconRight={<ArrowRight />}>Continue</Button></span>
            <span className="btn-demo__slot"><Button variant="ghost" icon={<Dots />} aria-label="More options" /></span>
            <span className="btn-demo__slot"><Button variant="secondary" size="lg">Large</Button></span>
          </div>
        </section>
        <section>
          <h4 className="btn-demo__label">Feedback and states</h4>
          <div className="btn-demo__row">
            <span className="btn-demo__slot"><Button variant="secondary" icon={copied ? <Check /> : <CopyIcon />} onClick={copy}>{copied ? "Copied" : "Copy link"}</Button></span>
            <span className="btn-demo__slot"><Button variant="secondary" icon={copied ? <Check /> : <CopyIcon />} aria-label={copied ? "Copied" : "Copy"} onClick={copy} /></span>
            <span className="btn-demo__slot"><Button variant="secondary" icon={uploaded ? <Check /> : <Upload />} loading={uploading} onClick={upload}>Upload file</Button></span>
            <span className="btn-demo__slot"><Button variant="secondary" disabled>Disabled</Button></span>
          </div>
          <p className="btn-demo__status" aria-live="polite">{status}</p>
        </section>
      </div>
    </div>
  );
}
