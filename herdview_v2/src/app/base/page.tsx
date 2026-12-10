import Link from "next/link";
import { SECTION_ORDER, groupBySection, itemKey, loadBroken, loadCatalog } from "./_ui/vendor-catalog";

export default function BaseIndexPage() {
  const catalog = loadCatalog();
  const broken = loadBroken();
  const grouped = groupBySection(catalog);
  const importable = catalog.filter((entry) => !(itemKey(entry) in broken)).length;

  return (
    <>
      <h1 className="text-2xl font-semibold">TavrixUI base</h1>
      <p className="mt-2 max-w-3xl text-body">
        {catalog.length} catalog items, {importable} importable as <code className="font-mono text-sm">@tavrix/&lt;section&gt;/&lt;id&gt;</code>.
        Open an item for its live preview, source and docs.
      </p>
      <p className="mt-1 text-sm text-muted">
        Also: <Link className="underline" href="/base/tokens">the tokens, dark and light</Link> and{" "}
        <Link className="underline" href="/design-system">the design-system pages</Link>.
      </p>

      {SECTION_ORDER.map((section) => (
        <section key={section} aria-labelledby={`section-${section}`} className="mt-10">
          <h2 id={`section-${section}`} className="text-lg font-semibold capitalize">
            {section} <span className="text-sm font-normal text-muted">{grouped[section].length}</span>
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {grouped[section].map((entry) => {
              const key = itemKey(entry);
              const reason = broken[key];
              return (
                <li key={key}>
                  <Link
                    href={`/base/${entry.section}/${entry.id}`}
                    className="block rounded-md border border-line bg-surface px-3 py-2 hover:border-line-strong focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    <span className="block text-sm font-medium">{entry.name}</span>
                    <span className="block font-mono text-xs text-muted">{entry.id}</span>
                    {reason ? <span className="mt-1 block text-xs text-warning">vendor-blocked (BROKEN.json)</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
