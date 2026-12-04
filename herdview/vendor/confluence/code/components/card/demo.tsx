/* Adapted from Affect UI (components/card-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { Card, CardContent, CardFooter, CardHeader } from "./index";
import "./demo.css";

const pixels = [
  [true, 0], [false, 120], [true, 240], [true, 120], [true, 240],
  [true, 360], [true, 240], [false, 360], [true, 480],
] as const;

const PixelMark = () => (
  <span className="crd-demo-mark" data-busy="" aria-hidden="true">
    {pixels.map(([on, delay], i) => <i key={i} {...(on ? { "data-on": "" } : {})} style={{ animationDelay: `${delay}ms` }} />)}
  </span>
);

const MoreIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" color="currentColor" strokeWidth="1.5" stroke="currentColor">
    <path d="M6.00449 12.5V12M18.0045 12.5V12M12.0045 12.5V12M7.00449 12.5C7.00449 11.9477 6.55677 11.5 6.00449 11.5C5.4522 11.5 5.00449 11.9477 5.00449 12.5C5.00449 13.0523 5.4522 13.5 6.00449 13.5C6.55677 13.5 7.00449 13.0523 7.00449 12.5ZM19.0045 12.5C19.0045 11.9477 18.5568 11.5 18.0045 11.5C17.4522 11.5 17.0045 11.9477 17.0045 12.5C17.0045 13.0523 18.5568 13.5 18.0045 13.5C18.5568 13.5 19.0045 13.0523 19.0045 12.5ZM13.0045 12.5C13.0045 11.9477 12.5568 11.5 12.0045 11.5C11.4522 11.5 11.0045 11.9477 11.0045 12.5C11.0045 13.0523 11.4522 13.5 12.0045 13.5C12.5568 13.5 13.0045 13.0523 13.0045 12.5Z" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const modes = [
  { id: "draft", label: "Draft only", description: "You send every reply" },
  { id: "send", label: "Send for me", description: "Asks before refunds" },
];

/** The preview from the upstream page: a running agent card and a pick-one list of reply modes. */
export default function CardDemo() {
  const [selected, setSelected] = useState("draft");

  return (
    <div className="crd-demo">
      <Card as="section" aria-label="Support triage">
        <CardHeader
          title="Support triage"
          description="Sorts new tickets and drafts the first reply"
          icon={<span className="crd-demo__tile"><PixelMark /></span>}
          action={<button type="button" className="crd-demo__more" aria-label="More for Support triage"><MoreIcon /></button>}
        />
        <CardContent>
          <dl className="crd-demo__stats">
            <div><dt>Tickets</dt><dd>142</dd></div>
            <div><dt>Resolved</dt><dd>96%</dd></div>
            <div><dt>Spent today</dt><dd>$4.20</dd></div>
          </dl>
        </CardContent>
        <CardFooter>
          <span className="crd-demo__state">Running · started 2 min ago</span>
          <button type="button" className="crd-demo__btn">Open</button>
        </CardFooter>
      </Card>
      <div className="crd-demo__label" id="crd-demo-mode">Replies</div>
      <ul className="crd-demo__modes" aria-labelledby="crd-demo-mode">
        {modes.map((mode) => (
          <Card as="li" key={mode.id} interactive selected={selected === mode.id}>
            <CardHeader
              titleAs="p"
              title={<button type="button" aria-pressed={selected === mode.id} onClick={() => setSelected(mode.id)}>{mode.label}</button>}
              description={mode.description}
            />
          </Card>
        ))}
      </ul>
    </div>
  );
}
