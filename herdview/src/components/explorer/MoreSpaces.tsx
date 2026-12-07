import { useT } from "@/lib/i18n";

/** A native disclosure button adjacent to the ARIA tree, in the same scroll area. */
export function MoreSpaces({ count, expanded, onToggle }: { count: number; expanded: boolean; onToggle: () => void }) {
  const { t } = useT();
  return (
    <button type="button" role="button" className="hv-x-more-spaces" data-testid="x4-more-spaces"
      aria-expanded={expanded} aria-description={expanded ? undefined : t("explorer.moreSpacesAria", { n: count })}
      onClick={onToggle}>
      {expanded ? t("explorer.fewerSpaces") : t("explorer.moreSpaces", { n: count })}
    </button>
  );
}
