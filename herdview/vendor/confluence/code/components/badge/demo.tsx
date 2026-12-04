/* Adapted from Affect UI (components/badge-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { Badge, type HugeIcon } from "./index";
import "./demo.css";

/* Hugeicons-style icon objects – Badge draws them inline at the tone's stroke. */
const clock: HugeIcon = [
  ["circle", { cx: 12, cy: 12, r: 10, stroke: "currentColor", strokeWidth: 2 }],
  ["path", { d: "M12 8V12L14 14", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2 }],
];

const pause: HugeIcon = [
  ["path", { d: "M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7Z", stroke: "currentColor", strokeWidth: 2 }],
  ["path", { d: "M14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z", stroke: "currentColor", strokeWidth: 2 }],
];

/**
 * Local preview: the runs card from the upstream page – every badge in its place:
 * a live pulsing Running, a Needs you dot, Done and Failed, two icons, a round
 * count that caps at 99+, and the purple Beta kind.
 */
export function BadgeDemo() {
  return (
    <div className="bdg-demo">
      <div className="bdg-demo__card">
        <div className="bdg-demo__head">
          <span className="bdg-demo__title">Runs <Badge count={6} /></span>
          <span className="bdg-demo__inbox">Needs you <Badge tone="warning" count={128} aria-label="128 waiting" /></span>
        </div>
        <ul className="bdg-demo__list">
          <li className="bdg-demo__row">
            <span className="bdg-demo__text">
              <span className="bdg-demo__name">Sync invoices to billing-api</span>
              <span className="bdg-demo__meta">Started 2 min ago</span>
            </span>
            <Badge tone="info" live>Running</Badge>
          </li>
          <li className="bdg-demo__row">
            <span className="bdg-demo__text">
              <span className="bdg-demo__name">Draft replies for 14 tickets</span>
              <span className="bdg-demo__meta">Waiting since 10:42</span>
            </span>
            <Badge tone="warning" dot>Needs you</Badge>
          </li>
          <li className="bdg-demo__row">
            <span className="bdg-demo__text">
              <span className="bdg-demo__name">Weekly usage report</span>
              <span className="bdg-demo__meta">Finished in 3m 12s</span>
            </span>
            <Badge tone="success">Done</Badge>
          </li>
          <li className="bdg-demo__row">
            <span className="bdg-demo__text">
              <span className="bdg-demo__name">Migrate webhooks to v2</span>
              <span className="bdg-demo__meta">Rate limited by GitHub</span>
            </span>
            <Badge tone="danger">Failed</Badge>
          </li>
          <li className="bdg-demo__row">
            <span className="bdg-demo__text">
              <span className="bdg-demo__name">Re-index the help center</span>
              <span className="bdg-demo__meta">Tomorrow at 06:00</span>
            </span>
            <Badge tone="neutral" icon={clock}>Scheduled</Badge>
          </li>
          <li className="bdg-demo__row">
            <span className="bdg-demo__text">
              <span className="bdg-demo__name">Clean up stale branches</span>
              <span className="bdg-demo__meta">Paused by Mara</span>
            </span>
            <Badge tone="neutral" icon={pause}>Paused</Badge>
          </li>
        </ul>
        <div className="bdg-demo__foot">
          <span className="bdg-demo__agent">Triage agent</span>
          <Badge tone="purple" size="md">Beta</Badge>
        </div>
      </div>
    </div>
  );
}

export default BadgeDemo;
