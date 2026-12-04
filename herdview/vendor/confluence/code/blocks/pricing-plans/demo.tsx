import { PricingPlans, type PricingPlan } from ".";
import "./demo.css";

const featureNames = ["Unlimited dashboards", "Custom domains", "API access", "Scheduled reports", "SSO", "Dedicated onboarding"];
const plans: PricingPlan[] = [
  { name: "Starter", monthly: 29, yearly: 24, limits: [{ label: "Monthly visitors", value: "10k" }, { label: "Seats", value: "2" }, { label: "Workspaces", value: "1" }], sync: "Hourly", integrations: "Choose 2 of 7", features: [...featureNames.map((label, i) => ({ label, included: i === 0 || i === 3 })), { label: "Email support", included: true }] },
  { name: "Growth", monthly: 99, yearly: 79, badge: "Popular", limits: [{ label: "Monthly visitors", value: "100k" }, { label: "Seats", value: "10" }, { label: "Workspaces", value: "3" }], sync: "Every 15 min", integrations: "Choose 4 of 7", features: [...featureNames.map((label, i) => ({ label, included: i < 4 })), { label: "Chat + Email support", included: true }] },
  { name: "Scale", monthly: 249, yearly: 199, limits: [{ label: "Monthly visitors", value: "1M" }, { label: "Seats", value: "Unlimited" }, { label: "Workspaces", value: "10" }], sync: "Real-time", integrations: "Choose 7 of 7", features: [...featureNames.map((label, i) => ({ label, included: i !== 4 })), { label: "Priority support + Slack channel", included: true }] },
];

export default function PricingPlansDemo() {
  return <div className="pricing-plans-demo"><PricingPlans plans={plans} /></div>;
}
