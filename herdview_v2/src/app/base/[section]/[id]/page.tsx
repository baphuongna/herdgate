import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Preview } from "../../_ui/Preview";
import { SECTION_ORDER, itemKey, loadBroken, loadCatalog, loadDocs, readSource, type ItemDocs, type SourceView } from "../../_ui/vendor-catalog";

// Every item is a static page: the preview mounts in the browser, the source and docs are read at build time.
export const dynamicParams = false;

interface Params {
  section: string;
  id: string;
}

export function generateStaticParams(): Params[] {
  return loadCatalog().map(({ section, id }) => ({ section, id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { section, id } = await params;
  const entry = loadCatalog().find((item) => item.section === section && item.id === id);
  return { title: `${entry?.name ?? id} · Base · herdview_v2` };
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

const List = ({ items }: { items: readonly string[] }) => (
  <ul className="list-disc space-y-1 pl-5 text-body">
    {items.map((text) => (
      <li key={text}>{text}</li>
    ))}
  </ul>
);

function Source({ view }: { view: SourceView }) {
  return (
    <div>
      <p className="font-mono text-xs text-muted">
        {view.file} · {view.shownLines === view.totalLines ? `${view.totalLines} lines` : `first ${view.shownLines} of ${view.totalLines} lines`}
      </p>
      <pre className="mt-1 max-h-[32rem] overflow-auto rounded-md border border-line bg-surface p-3 font-mono text-xs leading-relaxed">{view.text}</pre>
    </div>
  );
}

function Docs({ docs }: { docs: ItemDocs }) {
  return (
    <>
      {docs.whenToUse?.length ? <Block title="When to use"><List items={docs.whenToUse} /></Block> : null}
      {docs.whenNotToUse?.length ? <Block title="When not to"><List items={docs.whenNotToUse.map((entry) => entry.text)} /></Block> : null}
      {docs.usage ? <Block title="Usage"><pre className="overflow-auto rounded-md border border-line bg-surface p-3 font-mono text-xs">{docs.usage}</pre></Block> : null}
      {docs.props?.length ? (
        <Block title="Props">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-muted">
                <tr><th className="py-1 pr-4">Name</th><th className="py-1 pr-4">Type</th><th className="py-1 pr-4">Default</th><th className="py-1">Description</th></tr>
              </thead>
              <tbody>
                {docs.props.map((prop) => (
                  <tr key={prop.name} className="border-t border-line align-top">
                    <td className="py-1 pr-4 font-mono">{prop.name}</td>
                    <td className="py-1 pr-4 font-mono text-xs">{prop.type}</td>
                    <td className="py-1 pr-4 font-mono text-xs">{prop.default ?? ""}</td>
                    <td className="py-1 text-body">{prop.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Block>
      ) : null}
      {docs.keyboard?.length ? <Block title="Keyboard"><List items={docs.keyboard} /></Block> : null}
      {docs.accessibility?.length ? <Block title="Accessibility"><List items={docs.accessibility} /></Block> : null}
    </>
  );
}

export default async function BaseItemPage({ params }: { params: Promise<Params> }) {
  const { section, id } = await params;
  const entry = loadCatalog().find((item) => item.section === section && item.id === id);
  if (!entry || !SECTION_ORDER.includes(entry.section)) notFound();
  const key = itemKey(entry);
  const blocked = loadBroken()[key];
  const index = readSource(key, "index.tsx");
  const demo = readSource(key, "demo.tsx");
  const docs = loadDocs(key);

  return (
    <article>
      <p className="text-sm text-muted"><Link href="/base" className="underline">Base</Link> / {entry.section}</p>
      <h1 className="mt-1 text-2xl font-semibold">{entry.name}</h1>
      <p className="font-mono text-xs text-muted" data-item-key={key}>{blocked ? key : `@tavrix/${key}`}</p>
      {entry.description ? <p className="mt-2 max-w-3xl text-body">{entry.description}</p> : null}

      {blocked ? (
        <p role="note" data-preview="blocked" className="mt-6 rounded-md border border-line bg-surface p-3 text-sm text-warning">
          Not importable (vendor BROKEN.json): {blocked}
        </p>
      ) : (
        <div className="mt-6"><Preview itemKey={key} /></div>
      )}

      {docs ? <Docs docs={docs} /> : null}
      {index ? <Block title="Source"><Source view={index} /></Block> : null}
      {demo ? <Block title="Demo source"><Source view={demo} /></Block> : null}
    </article>
  );
}
