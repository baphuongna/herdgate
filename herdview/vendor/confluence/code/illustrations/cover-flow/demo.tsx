/* Adapted from Affect UI (illustrations/cover-flow demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { CoverFlow, type CoverFlowItem } from "./index";
import "./demo.css";

/** Local preview: the ten-gradient “Gradient collection” from the upstream page. */
const GRADIENTS: [title: string, from: string, to: string][] = [
  ["Stone", "#F4F4F5", "#D4D4D8"],
  ["Mint", "#F0FBF7", "#B6E4D3"],
  ["Sky", "#EFF6FF", "#BCD6FB"],
  ["Sage", "#F0F7F2", "#BFDCC8"],
  ["Blush", "#FDF2F8", "#F5B5D6"],
  ["Sand", "#FDFAF3", "#EAD9B8"],
  ["Lilac", "#F5F3FF", "#CDC3F5"],
  ["Ice", "#F0FAFF", "#B8E0F0"],
  ["Peach", "#FFF7ED", "#F6C9A4"],
  ["Mist", "#F8FAFC", "#CBD5E1"],
];

const ITEMS: CoverFlowItem[] = GRADIENTS.map(([title, from, to]) => ({
  id: title,
  title,
  subtitle: `${from} → ${to}`,
  cover: <div className="cf-demo__gradient" style={{ background: `linear-gradient(160deg, ${from}, ${to})` }} />,
}));

export function CoverFlowDemo() {
  return (
    <div className="cf-demo">
      <CoverFlow items={ITEMS} itemWidth={240} itemHeight={320} defaultIndex={4} aria-label="Gradient collection" />
    </div>
  );
}

export default CoverFlowDemo;
