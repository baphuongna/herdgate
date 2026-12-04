/* Adapted from Affect UI (components/filter-menu-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { FilterMenu, type FilterGroup } from "./index";
import "./demo.css";

const groups: FilterGroup[] = [
  {
    id: "stage",
    label: "Stage",
    options: [
      { id: "new", label: "New lead" },
      { id: "qualified", label: "Qualified" },
      { id: "proposal", label: "Proposal sent" },
      { id: "negotiation", label: "Negotiation" },
    ],
  },
  {
    id: "deal",
    label: "Deal size",
    chipPrefix: "Deal: ",
    options: [
      { id: "under5k", label: "Under $5k" },
      { id: "5k20k", label: "$5k–20k" },
      { id: "20k50k", label: "$20k–50k" },
      { id: "over50k", label: "Over $50k" },
    ],
  },
  {
    id: "region",
    label: "Region",
    options: [
      { id: "dach", label: "DACH" },
      { id: "nordics", label: "Nordics" },
      { id: "uk-ie", label: "UK & Ireland" },
      { id: "north-america", label: "North America" },
      { id: "apac", label: "APAC" },
    ],
  },
];

/** The preview from the upstream page: three filter groups with one choice in each. */
export function FilterMenuDemo() {
  return (
    <div className="filter-menu-demo">
      <FilterMenu
        groups={groups}
        defaultValue={{ stage: ["qualified"], deal: ["5k20k"], region: ["dach"] }}
      />
    </div>
  );
}

export default FilterMenuDemo;
