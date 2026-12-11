"use client";

/*
 * Insights > Lab (ticket 09). Features herdview has no data for yet, shown as samples; every card says "Sample data" and
 * nothing here is about your panes. Layout borrowed from the base `pairing-code` + `onboarding-form` screens (T3, read, not
 * imported). Built from T2: base text-field, button, badge; kit toast. Pairing always answers honestly that it is not available.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TextField } from "@tavrix/components/text-field";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { useT } from "@/lib/i18n";

export function LabTab() {
  const { t } = useT();
  const [code, setCode] = useState("");
  const [checked, setChecked] = useState(false);
  const [name, setName] = useState("");

  return (
    <div data-testid={TESTID.insights.lab} className="flex max-w-2xl flex-col gap-6">
      <p className="text-sm text-(--aui-muted)">{t("ins9.lab.note")}</p>
      <article aria-label={t("ins9.lab.pair")} className="flex flex-col gap-3 rounded-lg border border-(--aui-border) p-4">
        <header className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{t("ins9.lab.pair")}</h3>
          <Badge>{t("ins9.lab.sample")}</Badge>
        </header>
        <TextField label={t("ins9.lab.pairCode")} value={code} inputMode="numeric" maxLength={6} onChange={(event) => { setCode(event.target.value); setChecked(false); }} error={checked ? t("ins9.lab.pairWhy") : undefined} />
        <div><Button size="sm" variant="secondary" disabled={code.length === 0} onClick={() => setChecked(true)}>{t("ins9.lab.pairCheck")}</Button></div>
      </article>
      <article aria-label={t("ins9.lab.onboard")} className="flex flex-col gap-3 rounded-lg border border-(--aui-border) p-4">
        <header className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{t("ins9.lab.onboard")}</h3>
          <Badge>{t("ins9.lab.sample")}</Badge>
        </header>
        <TextField label={t("ins9.lab.onboardName")} value={name} onChange={(event) => setName(event.target.value)} />
        <div><Button size="sm" onClick={() => toast({ tone: "info", message: t("ins9.lab.onboardNone") })}>{t("ins9.lab.onboardSend")}</Button></div>
      </article>
    </div>
  );
}
