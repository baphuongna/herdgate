"use client";

import { useEffect, useState } from "react";
import { ToolCallCard, ToolCallGroup } from ".";
import "./demo.css";

const searchResults = {
  results: [
    { title: "HubSpot Sales Hub pricing", url: "https://www.hubspot.com/pricing/sales", price_per_seat: 90 },
    { title: "Pipedrive plans and pricing", url: "https://www.pipedrive.com/en/pricing", price_per_seat: 49 },
    { title: "Attio pricing", url: "https://attio.com/pricing", price_per_seat: 59 },
    { title: "Salesforce Starter Suite", url: "https://www.salesforce.com/sales/pricing", price_per_seat: 25 },
    { title: "Close CRM pricing", url: "https://www.close.com/pricing", price_per_seat: 49 },
  ],
  total: 5,
  cached: false,
};

const searchIcon = <svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.25" /><path d="m10.25 10.25 3 3" /></svg>;
const pageIcon = <svg viewBox="0 0 16 16"><path d="M4 2.75h5l3 3v7.5H4z" /><path d="M9 2.75v3h3M6 9h4M6 11h3" /></svg>;
const crmIcon = <svg viewBox="0 0 16 16"><rect x="2.75" y="3.25" width="10.5" height="9.5" rx="2" /><path d="M2.75 6.5h10.5M6 3.25v9.5" /></svg>;

export default function ToolCallCardDemo() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setStep((step + 1) % 5), [1500, 1200, 1300, 1100, 5900][step]);
    return () => window.clearTimeout(timer);
  }, [step]);

  return (
    <div className="tc-demo">
      <div className="tc-demo__chat">
        <p className="tc-demo__you">Compare CRM pricing for our 10-person team and check open deals.</p>
        <ToolCallGroup defaultOpen>
          <ToolCallCard name="search_web" summary={step === 0 ? "Searching the web for 'CRM pricing 2026'" : "Searched the web for 'CRM pricing 2026'"} icon={searchIcon} status={step === 0 ? "running" : "success"} duration={1500} args={{ query: "CRM pricing 2026 small sales team", max_results: 5 }} result={step > 0 ? searchResults : undefined} />
          {step >= 1 && <ToolCallCard name="fetch_page" summary={step >= 3 ? "Read hubspot.com/pricing" : "Reading hubspot.com/pricing"} icon={pageIcon} status={step === 1 ? "running" : step === 2 ? "error" : "success"} duration={1100} args={{ url: "https://www.hubspot.com/pricing/sales", timeout_ms: 8000 }} error="Request timed out after 8s – hubspot.com didn't respond." onRetry={() => setStep(3)} result={step >= 3 ? { status: 200, title: "Sales Hub Pricing", words: 2140 } : undefined} />}
          {step >= 3 && <ToolCallCard name="crm.list_deals" summary={step === 3 ? "Looking up open deals" : "Looked up open deals"} icon={crmIcon} status={step === 3 ? "running" : "success"} duration={2500} args={{ stage: "negotiation", owner: "me", limit: 10 }} result={step >= 4 ? { deals: 3 } : undefined} />}
        </ToolCallGroup>
      </div>
    </div>
  );
}
