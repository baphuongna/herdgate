/* Demo of Affect UI's Rating preview: an answer card with thumbs, a 5-star run rating and a read-only average. */
"use client";

import { Rating } from "./index";

const ANSWER = "Three of the five competitors raised prices this quarter, by 8 to 15%. Linear and Height moved seats to annual billing only; the others kept monthly plans.";
const PIXELS = [true, true, true, false, true, false, true, false, true];

export function RatingDemo() {
  return (
    <div className="w-[400px] max-w-full overflow-hidden rounded-[10px] border border-line bg-surface text-[13px] leading-5 text-ink">
      <div className="grid gap-2 px-4 pt-3.5 pb-2.5">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="grid w-4 grid-cols-3 gap-[1.5px]">
            {PIXELS.map((on, i) => <i key={i} className={`size-1 rounded-[1px] ${on ? "bg-primary" : "bg-line"}`} />)}
          </span>
          <span className="font-medium">Research agent</span>
          <span className="text-xs text-muted">2m</span>
        </div>
        <p className="text-muted">{ANSWER}</p>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted" aria-live="polite">Was this helpful?</span>
          <Rating variant="thumbs" size="sm" aria-label="Rate this answer" />
        </div>
      </div>
      <div className="flex items-center gap-3 px-4 py-2">
        <span id="rate-this-run" className="font-medium">Rate this run</span>
        <Rating defaultValue={4} aria-labelledby="rate-this-run" />
        <span className="text-muted">Great</span>
      </div>
      <div className="flex items-center gap-2 px-4 pb-3 text-xs text-muted">
        <Rating readOnly value={4.5} aria-label="4.5 out of 5" />
        <span><b className="font-semibold text-ink">4.5</b> · 2,184 runs rated</span>
      </div>
    </div>
  );
}

export default RatingDemo;
