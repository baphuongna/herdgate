/*
 * Insights › Lab: the catalog items herdview has no data for yet, shown as the features they would
 * become, area by area. Every card says "Sample data" — nothing here is about your panes. Two
 * shells wear herdview's words: pairing a phone (herdview has no pairing yet, so any code is
 * refused honestly) and the vendor's onboarding form.
 */
import { useState } from "react";
import { OnboardingForm, PairingCode, SampleBadge, SampleScenes, ShelfCard, SHELF, SHELF_AREAS, type ShelfArea } from "@/components/kit/insights";
import { Segmented, SectionHeader, toast } from "@/components/kit";

type PairStatus = "idle" | "verifying" | "error" | "success";
/** How long the shell "checks" a code before it says pairing is not available. */
const PAIR_CHECK_MS = 600;

function PairingShell() {
  const [status, setStatus] = useState<PairStatus>("idle");
  return (
    <article className="hv-lab-card" aria-label="Pair a phone">
      <header className="hv-lab-card__head">
        <h4 className="hv-lab-card__title">Pair a phone</h4>
        <SampleBadge />
      </header>
      <div className="hv-lab-card__body">
        <PairingCode
          status={status}
          error="Pairing is not available on this host yet. Open herdview on the phone and sign in instead."
          onComplete={() => {
            setStatus("verifying");
            window.setTimeout(() => setStatus("error"), PAIR_CHECK_MS);
          }}
          onReset={() => setStatus("idle")}
        />
      </div>
    </article>
  );
}

function OnboardingShell() {
  return (
    <article className="hv-lab-card" aria-label="Onboarding form">
      <header className="hv-lab-card__head">
        <h4 className="hv-lab-card__title">Onboarding form</h4>
        <SampleBadge />
      </header>
      <div className="hv-lab-card__body">
        <OnboardingForm onComplete={() => { toast({ tone: "info", message: "Sample form: nothing was saved." }); }} />
      </div>
    </article>
  );
}

/** The catalog lists every item; it has no per-item route, so the link opens the catalog itself. */
const CATALOG_HREF = "#/catalog";

export function LabTab() {
  const [area, setArea] = useState<ShelfArea | "all">("all");
  const areas = SHELF_AREAS.filter((item) => area === "all" || item.id === area);
  const options = [{ value: "all" as const, label: "All", count: SHELF.length + 8 }, ...SHELF_AREAS.map((item) => ({
    value: item.id,
    label: item.label,
    count: SHELF.filter((entry) => entry.area === item.id).length + (item.id === "visuals" ? 6 : item.id === "tools" ? 2 : 0),
  }))];
  return (
    <div className="hv-lab">
      <p className="hv-lab__intro">
        Ideas for herdview, built from catalog components with their own sample data. Nothing on this tab reads or changes your panes.
      </p>
      <div className="hv-lab__areas">
        <Segmented<ShelfArea | "all"> label="Area" options={options} value={area} onChange={setArea} kind="tabs" />
      </div>
      {areas.map((item) => (
        <section key={item.id} className="hv-lab__area" aria-label={item.label}>
          <SectionHeader as="h3" label={item.label} count={SHELF.filter((entry) => entry.area === item.id).length} />
          <p className="hv-lab__blurb">{item.blurb}</p>
          <div className="hv-lab__grid">
            {item.id === "tools" && <><PairingShell /><OnboardingShell /></>}
            {SHELF.filter((entry) => entry.area === item.id).map((entry) => (
              <ShelfCard key={entry.key} entry={entry} catalogHref={CATALOG_HREF} />
            ))}
            {item.id === "visuals" && <SampleScenes />}
          </div>
        </section>
      ))}
    </div>
  );
}
