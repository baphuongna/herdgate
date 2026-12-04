/* Adapted from Affect UI (illustrations/glass-folder.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useId } from "react";

/*
 * Glass Folder – a glassy blue folder holding three documents, in a single self-contained file.
 * The frosted pocket tips forward on hover while each document shifts and turns on its own.
 * Everything is sized in container units, on a 600 × 500 viewBox.
 */

export type GlassFolderProps = {
  className?: string;
  /** Accessible description of the illustration */
  label?: string;
};

const FOLDER =
  "M38 0H176Q196 0 204 14L218 30Q224 38 246 38H562Q600 38 600 76V462Q600 500 562 500H38Q0 500 0 462V38Q0 0 38 0Z";

const LINES = [
  { x: 30, y: 87, width: 78 },
  { x: 30, y: 115, width: 180 },
  { x: 30, y: 143, width: 140 },
  { x: 30, y: 171, width: 175 },
  { x: 30, y: 199, width: 126 },
  { x: 30, y: 227, width: 168 },
  { x: 30, y: 255, width: 110 },
];

export function GlassFolder({
  className,
  label = "Blue folder holding three documents behind a frosted front pocket",
}: GlassFolderProps) {
  const id = "ui-fd" + useId().replace(/[^a-zA-Z0-9_-]/g, "");

  return (
    <div className={["ui-fd", className].filter(Boolean).join(" ")} role="img" aria-label={label}>
      <div className="ui-fd-icon" aria-hidden="true">
        <svg className="ui-fd-layer ui-fd-back" viewBox="0 0 600 500">
          <defs>
            <filter id={`${id}-hl`} x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="blur" />
              <feOffset in="blur" dy="3" result="offset" />
              <feComposite in="blur" in2="offset" operator="arithmetic" k2="1" k3="-1" result="diff" />
              <feFlood floodColor="#fff" floodOpacity="0.65" />
              <feComposite in2="diff" operator="in" result="light" />
              <feComposite in="light" in2="SourceAlpha" operator="in" />
            </filter>
          </defs>
          <path className="ui-fd-back-fill" d={FOLDER} fill="#5bb7ea" />
          <path d={FOLDER} fill="#000" filter={`url(#${id}-hl)`} />
        </svg>
        <svg className="ui-fd-layer" viewBox="0 0 600 500">
          <defs>
            <linearGradient id={`${id}-paper`} x1="0" y1="0" x2="0" y2="1">
              <stop className="ui-fd-paper-top" offset="0%" stopColor="#fff" />
              <stop className="ui-fd-paper-bottom" offset="100%" stopColor="#eaf2f8" />
            </linearGradient>
            <symbol id={`${id}-doc`} overflow="visible">
              <rect
                className="ui-fd-paper"
                x="0.6"
                y="0.6"
                width="278.8"
                height="348.8"
                rx="19.4"
                fill={`url(#${id}-paper)`}
                stroke="rgba(0,0,0,0.12)"
                strokeWidth="1.2"
              />
              {LINES.map((line) => (
                <rect
                  key={line.y}
                  className="ui-fd-line"
                  x={line.x}
                  y={line.y}
                  width={line.width}
                  height="9"
                  rx="4.5"
                  fill="rgba(0,0,0,0.12)"
                />
              ))}
            </symbol>
          </defs>
          <use className="ui-fd-doc ui-fd-doc--left" href={`#${id}-doc`} />
          <use className="ui-fd-doc ui-fd-doc--right" href={`#${id}-doc`} />
          <use className="ui-fd-doc ui-fd-doc--middle" href={`#${id}-doc`} />
        </svg>
        <div className="ui-fd-front" />
      </div>
    </div>
  );
}
