"use client";

import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from ".";
import "./demo.css";

const runs = [
  ["Summarize churn interviews", "Running · 1m 12s", "running"],
  ["Draft Q3 pricing memo", "Done · 3m 40s", "done"],
  ["Tag 214 support tickets", "Done · 58s", "done"],
  ["Sync invoices to billing-api", "Failed · 12s", "failed"],
  ["Weekly usage report", "Done · 4m 05s", "done"],
];
const log = [
  ["14:02:07", "Read 18 interview notes from /research/churn"],
  ["14:02:19", "Grouped quotes into 5 themes"],
  ["14:02:44", "Asked billing-api for plan changes in Q3"],
  ["14:03:01", "Writing the summary …"],
];

export function ResizableDemo() {
  return <div className="rsz-demo"><section className="rsz-demo__frame" aria-label="Agent workspace">
    <ResizablePanelGroup direction="horizontal">
      <ResizablePanel defaultSize={34} minSize={18} maxSize={55} collapsible>
        <div className="rsz-demo__pane"><div className="rsz-demo__head"><span className="rsz-demo__label">Runs</span><span className="rsz-demo__count">5</span></div>
          <ul className="rsz-demo__runs">{runs.map(([name, meta, state], i) => <li className="rsz-demo__run" data-selected={i === 0 || undefined} key={name}><span className="rsz-demo__mark" data-state={state} aria-hidden="true"/><span className="rsz-demo__text"><span className="rsz-demo__name" title={name}>{name}</span><span className="rsz-demo__meta">{meta}</span></span></li>)}</ul>
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle aria-label="Resize the runs list" />
      <ResizablePanel defaultSize={66} minSize={30}>
        <ResizablePanelGroup direction="vertical">
          <ResizablePanel defaultSize={62} minSize={30}><div className="rsz-demo__pane"><div className="rsz-demo__head"><span className="rsz-demo__label">Output</span></div><div className="rsz-demo__body"><p className="rsz-demo__title">Summarize churn interviews</p><p>Most customers who left in Q3 did so within two weeks of a price change. Five themes came up again and again: surprise overage fees, unclear credit packs, missing annual discounts, slow support replies and seats they no longer used.</p></div></div></ResizablePanel>
          <ResizableHandle aria-label="Resize the log" />
          <ResizablePanel defaultSize={38}><div className="rsz-demo__pane"><div className="rsz-demo__head"><span className="rsz-demo__label">Log</span></div><ol className="rsz-demo__log">{log.map(([time, line]) => <li key={time}><span className="rsz-demo__time">{time}</span><span className="rsz-demo__line">{line}</span></li>)}</ol></div></ResizablePanel>
        </ResizablePanelGroup>
      </ResizablePanel>
    </ResizablePanelGroup>
  </section></div>;
}
