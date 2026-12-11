import { CONCEPTS } from "../../components/kit/concepts.ts";
import { ThemeToggle } from "../base/_ui/ThemeToggle";
import { TESTID } from "../../../scripts/testids.ts";
import { Gallery } from "./_ui/Gallery";

export const metadata = { title: "Kit · herdview_v2" };

export default function KitPage() {
  const covered = CONCEPTS.filter((row) => row.verdict === "base").length;
  return (
    <div data-testid={TESTID.kit.page} className="min-h-screen bg-page text-ink">
      <header className="sticky top-0 z-10 flex items-center gap-6 border-b border-line bg-page px-6 py-3">
        <h1 className="text-base font-semibold">herdview kit</h1>
        <div className="ml-auto" data-testid={TESTID.kit.theme}>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <p className="max-w-3xl text-body">
          Herdview&apos;s own layer over the base: every kit file in every state. The base covers {covered} of {CONCEPTS.length} concepts the old kit named; the rest is below.
        </p>
        <section data-testid={TESTID.kit.concepts} className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Concept audit: does the base cover it</caption>
            <thead className="text-muted">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">Concept</th>
                <th scope="col" className="py-2 pr-4 font-medium">Verdict</th>
                <th scope="col" className="py-2 pr-4 font-medium">Base</th>
                <th scope="col" className="py-2 pr-4 font-medium">Kit file</th>
              </tr>
            </thead>
            <tbody>
              {CONCEPTS.map((row) => (
                <tr key={row.concept} className="border-t border-line align-top">
                  <td className="py-2 pr-4">{row.concept}</td>
                  <td className="py-2 pr-4 font-mono">{row.verdict}</td>
                  <td className="py-2 pr-4">{row.base}</td>
                  <td className="py-2 pr-4 font-mono">{row.file ?? "none"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <Gallery />
      </main>
    </div>
  );
}
