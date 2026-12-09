/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
import type { ReactNode } from "react";

/** Country codes the sample regions use; any other code draws a faint placeholder */
export type FlagCode =
  | "us" | "ar" | "mx" | "cn" | "in" | "es" | "de" | "lk" | "th" | "br" | "ch" | "gb" | "fr" | "jp" | "ca" | "au";

/* Simplified flags on a 20 × 14 grid, as upstream draws them */
const FLAGS: Record<FlagCode, ReactNode> = {
  us: (
    <>
      <rect width="20" height="14" fill="#fff" />
      {[0, 2, 4, 6, 8, 10, 12].map((y) => (
        <rect key={y} y={y} width="20" height="1.08" fill="#b22234" />
      ))}
      <rect width="9" height="7.5" fill="#3c3b6e" />
    </>
  ),
  ar: (
    <>
      <rect width="20" height="14" fill="#74acdf" />
      <rect y="4.67" width="20" height="4.67" fill="#fff" />
      <circle cx="10" cy="7" r="1.4" fill="#f6b40e" />
    </>
  ),
  mx: (
    <>
      <rect width="6.67" height="14" fill="#006847" />
      <rect x="6.67" width="6.67" height="14" fill="#fff" />
      <rect x="13.33" width="6.67" height="14" fill="#ce1126" />
      <circle cx="10" cy="7" r="1.3" fill="#8c6b3a" />
    </>
  ),
  cn: (
    <>
      <rect width="20" height="14" fill="#de2910" />
      <path d="M4 2.2l.8 2.3h2.4l-1.9 1.4.7 2.3L4 6.8 2 8.2l.7-2.3L.8 4.5h2.4z" fill="#ffde00" />
    </>
  ),
  in: (
    <>
      <rect width="20" height="4.67" fill="#ff9933" />
      <rect y="4.67" width="20" height="4.67" fill="#fff" />
      <rect y="9.33" width="20" height="4.67" fill="#138808" />
      <circle cx="10" cy="7" r="1.4" fill="none" stroke="#000080" strokeWidth="0.6" />
    </>
  ),
  es: (
    <>
      <rect width="20" height="14" fill="#aa151b" />
      <rect y="3.5" width="20" height="7" fill="#f1bf00" />
    </>
  ),
  de: (
    <>
      <rect width="20" height="4.67" fill="#1f1f1f" />
      <rect y="4.67" width="20" height="4.67" fill="#dd0000" />
      <rect y="9.33" width="20" height="4.67" fill="#ffce00" />
    </>
  ),
  lk: (
    <>
      <rect width="20" height="14" fill="#ffbe29" />
      <rect x="1" y="1" width="2.6" height="12" fill="#00534e" />
      <rect x="3.6" y="1" width="2.6" height="12" fill="#eb7400" />
      <rect x="7" y="1" width="12" height="12" fill="#8d153a" />
    </>
  ),
  th: (
    <>
      <rect width="20" height="14" fill="#a51931" />
      <rect y="2.33" width="20" height="9.33" fill="#f4f5f8" />
      <rect y="4.67" width="20" height="4.67" fill="#2d2a4a" />
    </>
  ),
  br: (
    <>
      <rect width="20" height="14" fill="#009c3b" />
      <path d="M10 1.8 18 7l-8 5.2L2 7z" fill="#ffdf00" />
      <circle cx="10" cy="7" r="2.7" fill="#002776" />
    </>
  ),
  ch: (
    <>
      <rect width="20" height="14" fill="#d52b1e" />
      <path d="M8.8 3h2.4v2.8H14v2.4h-2.8V11H8.8V8.2H6V5.8h2.8z" fill="#fff" />
    </>
  ),
  gb: (
    <>
      <rect width="20" height="14" fill="#012169" />
      <path d="M0 0 20 14M20 0 0 14" stroke="#fff" strokeWidth="2.8" />
      <path d="M0 0 20 14M20 0 0 14" stroke="#c8102e" strokeWidth="1" />
      <path d="M10 0v14M0 7h20" stroke="#fff" strokeWidth="4.2" />
      <path d="M10 0v14M0 7h20" stroke="#c8102e" strokeWidth="2.4" />
    </>
  ),
  fr: (
    <>
      <rect width="6.67" height="14" fill="#002395" />
      <rect x="6.67" width="6.67" height="14" fill="#fff" />
      <rect x="13.33" width="6.67" height="14" fill="#ed2939" />
    </>
  ),
  jp: (
    <>
      <rect width="20" height="14" fill="#fff" />
      <circle cx="10" cy="7" r="3.6" fill="#bc002d" />
    </>
  ),
  ca: (
    <>
      <rect width="20" height="14" fill="#fff" />
      <rect width="5" height="14" fill="#d80621" />
      <rect x="15" width="5" height="14" fill="#d80621" />
      <path
        d="M10 3.2l.9 1.7 1.2-.4-.4 2.3 1.4-.6-.4 1.6 1-.2-1.6 1.6.2.9-2.3-.3V12h-.4V9.8l-2.3.3.2-.9-1.6-1.6 1 .2-.4-1.6 1.4.6-.4-2.3 1.2.4z"
        fill="#d80621"
      />
    </>
  ),
  au: (
    <>
      <rect width="20" height="14" fill="#012169" />
      <path d="M0 0 9 7M9 0 0 7" stroke="#fff" strokeWidth="1.4" />
      <path d="M4.5 0v7M0 3.5h9" stroke="#fff" strokeWidth="2" />
      <path d="M4.5 0v7M0 3.5h9" stroke="#c8102e" strokeWidth="1" />
      {[
        [4.5, 11],
        [15, 3],
        [17.5, 6.5],
        [13, 8],
        [15.5, 11.5],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="0.8" fill="#fff" />
      ))}
    </>
  ),
};

/** A 16 × 11 country flag (decorative) */
export function RegionFlag({ code }: { code?: string }) {
  const flag = code && Object.hasOwn(FLAGS, code) ? FLAGS[code as FlagCode] : null;
  return (
    <svg className="ui-br-flag" viewBox="0 0 20 14" aria-hidden="true">
      {flag || <rect width="20" height="14" fill="currentColor" opacity="0.2" />}
    </svg>
  );
}
