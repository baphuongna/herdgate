/*
 * Kit recipe 2 — SectionHeader: the one 11 px muted heading with its count, above a hairline
 * (blueprint §6.1 #2, §7.3: every list opens with this, never with an explanation paragraph).
 * Free base: `separator` (the hairline).
 */
import { Separator } from "@confluence/components/separator/index";
import "@confluence/components/separator/index.css";

export type SectionHeaderProps = {
  /** h2 for top-level list sections, h3 nested inside them */
  as?: "h2" | "h3";
  label: string;
  /** A plain number, no separator marks in labels (§9.2) */
  count?: number;
  testId?: string;
};

export function SectionHeader({ as = "h2", label, count, testId }: SectionHeaderProps) {
  const Tag = as;
  return (
    <div className="hv-sechead" data-testid={testId}>
      <Tag className="hv-sechead__label">
        <span className="hv-sechead__text">{label}</span>
        {typeof count === "number" && <span className="hv-sechead__count"> {count}</span>}
      </Tag>
      <Separator className="hv-sechead__rule" />
    </div>
  );
}
