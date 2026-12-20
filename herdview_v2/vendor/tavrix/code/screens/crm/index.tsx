/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useState, type ComponentType, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { Button } from "../../components/button";
import DataTableImpl from "../../components/data-table";
import {
  AnalyticsIcon,
  AppShell,
  CurrencyIcon,
  EmptyState,
  GridViewIcon,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  Table01Icon,
  UserIcon,
  useToast,
  type AppShellProps,
  type HugeIcon,
  type ShellNavGroup,
  type ShellNavItem,
} from "../app-shell";
import { ArrowDown01Icon, Calendar03Icon, Folder01Icon, Link01Icon, PlusSignIcon } from "../app-shell/icons";
import {
  Briefcase01Icon,
  Building03Icon,
  FileAddIcon,
  Home01Icon,
  RefreshIcon,
  StarIcon,
  Tag01Icon,
  Target02Icon,
  TextAlignLeftIcon,
  UserGroupIcon,
  UserMultipleIcon,
} from "./icons";

/*
 * CRM – a Sales workspace on the app shell: a "Sales / Head of Sales ▾" path with a view menu and a favorite star,
 * a row of open views (Company CRM, Deals, Contacts, Renewals) as tabs, and the selected view as an editable
 * Data Table in a card. Deals, Contacts and Renewals are derived from the companies. `loading` shows a skeleton
 * table in the view's columns, `empty` the view's empty state with an Add button.
 */

export type CrmCompany = {
  /** Picks a brand logo when known (notion, linear, figma, stripe, shopify, airtable, hubspot, webflow, vercel, clickup) */
  id: string;
  name: string;
  category: string;
  domain: string;
  owner: string;
  value: number;
  stage: string;
  /** Last contact, e.g. "Today", "Mar 6" */
  contact: string;
};

export type CrmView = "Company CRM" | "Deals" | "Contacts" | "Renewals";

export type CrmScreenProps = Omit<AppShellProps, "children"> & {
  companies?: CrmCompany[];
  /** Skeleton table in place of the rows */
  loading?: boolean;
  /** The view's empty state */
  empty?: boolean;
  /** The empty state's Add button; without it a toast confirms */
  onAdd?: (view: CrmView) => void;
};

type Column = {
  key: string;
  label: string;
  icon?: ReactNode;
  type: "title" | "tag" | "link" | "number" | "text";
  width?: string;
  format?: (value: number) => string;
};
type Row = Record<string, ReactNode> & { id: string };

/* The catalog's Data Table (an untyped port of upstream's chunk) with the props this screen passes */
const DataTable = DataTableImpl as unknown as ComponentType<{
  title: string;
  icon: ReactNode;
  columns: Column[];
  rows: Row[];
  tagTones: Record<string, string>;
}>;

/* Hugeicons "chart line data" and "chart column" – the two icons upstream's demo defines inline */
const ChartLineIcon: HugeIcon = [
  [
    "path",
    {
      d: "M21 21H10C6.70017 21 5.05025 21 4.02513 19.9749C3 18.9497 3 17.2998 3 14V3",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M5 20C5.43938 16.8438 7.67642 8.7643 10.4282 8.7643C12.3301 8.7643 12.8226 12.6353 14.6864 12.6353C17.8931 12.6353 17.4282 4 21 4",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];
const ChartColumnIcon: HugeIcon = [
  [
    "path",
    {
      d: "M12 21C15.7497 21 17.6246 21 18.9389 20.0451C19.3634 19.7367 19.7367 19.3634 20.0451 18.9389C21 17.6246 21 15.7497 21 12C21 8.25027 21 6.3754 20.0451 5.06107C19.7367 4.6366 19.3634 4.26331 18.9389 3.95491C17.6246 3 15.7497 3 12 3C8.25027 3 6.3754 3 5.06107 3.95491C4.6366 4.26331 4.26331 4.6366 3.95491 5.06107C3 6.3754 3 8.25027 3 12C3 15.7497 3 17.6246 3.95491 18.9389C4.26331 19.3634 4.6366 19.7367 5.06107 20.0451C6.3754 21 8.25027 21 12 21Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M12 7V11M17 7V17M7 7V14",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];

const nav: ShellNavItem[] = [
  { label: "Home", icon: Home01Icon },
  { label: "Companies", icon: Building03Icon, count: 284 },
  { label: "Contacts", icon: UserMultipleIcon },
  { label: "Deals", icon: CurrencyIcon },
  { label: "Reports", icon: AnalyticsIcon },
];

const groups: ShellNavGroup[] = [
  {
    label: "Pipelines",
    items: [
      { label: "New business", icon: Target02Icon },
      { label: "Renewals", icon: RefreshIcon },
      { label: "Partnerships", icon: UserMultipleIcon },
    ],
  },
];

/* Simple Icons paths (CC0) with each brand's colour */
const logos: Record<string, [color: string, path: string]> = {
  notion: [
    "#171717",
    "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z",
  ],
  linear: [
    "#5E6AD2",
    "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z",
  ],
  figma: [
    "#F24E1E",
    "M15.852 8.981h-4.588V0h4.588c2.476 0 4.49 2.014 4.49 4.49s-2.014 4.491-4.49 4.491zM12.735 7.51h3.117c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019h-3.117V7.51zm0 1.471H8.148c-2.476 0-4.49-2.014-4.49-4.49S5.672 0 8.148 0h4.588v8.981zm-4.587-7.51c-1.665 0-3.019 1.355-3.019 3.019s1.354 3.02 3.019 3.02h3.117V1.471H8.148zm4.587 15.019H8.148c-2.476 0-4.49-2.014-4.49-4.49s2.014-4.49 4.49-4.49h4.588v8.98zM8.148 8.981c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h3.117V8.981H8.148zM8.172 24c-2.489 0-4.515-2.014-4.515-4.49s2.014-4.49 4.49-4.49h4.588v4.441c0 2.503-2.047 4.539-4.563 4.539zm-.024-7.51a3.023 3.023 0 0 0-3.019 3.019c0 1.665 1.365 3.019 3.044 3.019 1.705 0 3.093-1.376 3.093-3.068v-2.97H8.148zm7.704 0h-.098c-2.476 0-4.49-2.014-4.49-4.49s2.014-4.49 4.49-4.49h.098c2.476 0 4.49 2.014 4.49 4.49s-2.014 4.49-4.49 4.49zm-.097-7.509c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h.098c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019h-.098z",
  ],
  stripe: [
    "#635BFF",
    "M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z",
  ],
  shopify: [
    "#5fc88a",
    "M15.337 23.979l7.216-1.561s-2.604-17.613-2.625-17.73c-.018-.116-.114-.192-.211-.192s-1.929-.136-1.929-.136-1.275-1.274-1.439-1.411c-.045-.037-.075-.057-.121-.074l-.914 21.104h.023zM11.71 11.305s-.81-.424-1.774-.424c-1.447 0-1.504.906-1.504 1.141 0 1.232 3.24 1.715 3.24 4.629 0 2.295-1.44 3.76-3.406 3.76-2.354 0-3.54-1.465-3.54-1.465l.646-2.086s1.245 1.066 2.28 1.066c.675 0 .975-.545.975-.932 0-1.619-2.654-1.694-2.654-4.359-.034-2.237 1.571-4.416 4.827-4.416 1.257 0 1.875.361 1.875.361l-.945 2.715-.02.01zM11.17.83c.136 0 .271.038.405.135-.984.465-2.064 1.639-2.508 3.992-.656.213-1.293.405-1.889.578C7.697 3.75 8.951.84 11.17.84V.83zm1.235 2.949v.135c-.754.232-1.583.484-2.394.736.466-1.777 1.333-2.645 2.085-2.971.193.501.309 1.176.309 2.1zm.539-2.234c.694.074 1.141.867 1.429 1.755-.349.114-.735.231-1.158.366v-.252c0-.752-.096-1.371-.271-1.871v.002zm2.992 1.289c-.02 0-.06.021-.078.021s-.289.075-.714.21c-.423-1.233-1.176-2.37-2.508-2.37h-.115C12.135.209 11.669 0 11.265 0 8.159 0 6.675 3.877 6.21 5.846c-1.194.365-2.063.636-2.16.674-.675.213-.694.232-.772.87-.075.462-1.83 14.063-1.83 14.063L15.009 24l.927-21.166z",
  ],
  airtable: [
    "#18BFFF",
    "M11.992 1.966c-.434 0-.87.086-1.28.257L1.779 5.917c-.503.208-.49.908.012 1.116l8.982 3.558a3.266 3.266 0 0 0 2.454 0l8.982-3.558c.503-.196.503-.908.012-1.116l-8.957-3.694a3.255 3.255 0 0 0-1.272-.257zM23.4 8.056a.589.589 0 0 0-.222.045l-10.012 3.877a.612.612 0 0 0-.38.564v8.896a.6.6 0 0 0 .821.552L23.62 18.1a.583.583 0 0 0 .38-.551V8.653a.6.6 0 0 0-.6-.596zM.676 8.095a.644.644 0 0 0-.48.19C.086 8.396 0 8.53 0 8.69v8.355c0 .442.515.737.908.54l6.27-3.006.307-.147 2.969-1.436c.466-.22.43-.908-.061-1.092L.883 8.138a.57.57 0 0 0-.207-.044z",
  ],
  hubspot: [
    "#FF7A59",
    "M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z",
  ],
  webflow: [
    "#0190fe",
    "m24 4.515-7.658 14.97H9.149l3.205-6.204h-.144C9.566 16.713 5.621 18.973 0 19.485v-6.118s3.596-.213 5.71-2.435H0V4.515h6.417v5.278l.144-.001 2.622-5.277h4.854v5.244h.144l2.72-5.244H24Z",
  ],
  vercel: ["#171717", "m12 1.608 12 20.784H0Z"],
  clickup: [
    "#a651f0",
    "M2 18.439l3.69-2.828c1.961 2.56 4.044 3.739 6.363 3.739 2.307 0 4.33-1.166 6.203-3.704L22 18.405C19.298 22.065 15.941 24 12.053 24 8.178 24 4.788 22.078 2 18.439zM12.04 6.15l-6.568 5.66-3.036-3.52L12.055 0l9.543 8.296-3.05 3.509z",
  ],
};

/** First grapheme of a string (keeps emoji and accented letters whole) */
const firstGrapheme = (text: string) => {
  const value = text.trim();
  if (!value) return "";
  if (typeof Intl.Segmenter === "function") for (const part of new Intl.Segmenter().segment(value)) return part.segment;
  return Array.from(value)[0];
};

/** A company's brand mark on a white tile, or its initial */
function CompanyLogo({ id, name }: { id: string; name: string }) {
  const logo = logos[id];
  return (
    <span className="ui-as-crm__logo">
      {logo ? (
        <svg viewBox="0 0 24 24" fill={logo[0]} aria-hidden="true">
          <path d={logo[1]} />
        </svg>
      ) : (
        <b aria-hidden="true">{firstGrapheme(name).toUpperCase()}</b>
      )}
    </span>
  );
}

/* Figma's coloured mark (the tab shows it in colour on dark) */
function FigmaMark() {
  return (
    <svg viewBox="0 0 38 57" aria-hidden="true">
      <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE" />
      <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83" />
      <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262" />
      <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E" />
      <path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" fill="#A259FF" />
    </svg>
  );
}

/** A view tab's logo: the brand mark in white on the brand colour */
function TabLogo({ id }: { id: string }) {
  if (id === "figma")
    return (
      <span className="ui-as-crm__tab-logo" style={{ background: "#1e1e1e" }}>
        <FigmaMark />
      </span>
    );
  return (
    <span className="ui-as-crm__tab-logo" style={{ background: id === "notion" ? "#171717" : logos[id][0] }}>
      <svg viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true">
        <path d={logos[id][1]} />
      </svg>
    </span>
  );
}

export const sampleCompanies: CrmCompany[] = [
  { id: "notion", name: "Notion", category: "Productivity", domain: "notion.so", owner: "Mara Klein", value: 48000, stage: "Negotiation", contact: "Today" },
  { id: "linear", name: "Linear", category: "Planning", domain: "linear.app", owner: "Jonas Weber", value: 12500, stage: "Proposal", contact: "Yesterday" },
  { id: "figma", name: "Figma", category: "Design", domain: "figma.com", owner: "Mara Klein", value: 86000, stage: "Won", contact: "Mar 6" },
  { id: "stripe", name: "Stripe", category: "Payments", domain: "stripe.com", owner: "Lea Braun", value: 124000, stage: "Qualified", contact: "Mar 5" },
  { id: "shopify", name: "Shopify", category: "E-commerce", domain: "shopify.com", owner: "Jonas Weber", value: 9800, stage: "New", contact: "Mar 4" },
  { id: "vercel", name: "Vercel", category: "Developer Tools", domain: "vercel.com", owner: "Lea Braun", value: 62000, stage: "Proposal", contact: "Mar 3" },
  { id: "airtable", name: "Airtable", category: "Productivity", domain: "airtable.com", owner: "Mara Klein", value: 37500, stage: "Qualified", contact: "Mar 1" },
  { id: "hubspot", name: "HubSpot", category: "CRM", domain: "hubspot.com", owner: "Tom Fischer", value: 21000, stage: "New", contact: "Feb 27" },
  { id: "clickup", name: "ClickUp", category: "Planning", domain: "clickup.com", owner: "Tom Fischer", value: 6400, stage: "Lost", contact: "Feb 25" },
  { id: "webflow", name: "Webflow", category: "Design", domain: "webflow.com", owner: "Lea Braun", value: 18900, stage: "Negotiation", contact: "Feb 24" },
];

const colIcon = (icon: HugeIcon) => <Icon icon={icon} size={15} />;
const isNumber = (value: number) => Number.isFinite(value);

const companyColumns: Column[] = [
  { key: "company", label: "Company", icon: colIcon(TextAlignLeftIcon), type: "title", width: "16%" },
  { key: "category", label: "Category", icon: colIcon(Tag01Icon), type: "tag", width: "14%" },
  { key: "domain", label: "Domain", icon: colIcon(Link01Icon), type: "link", width: "14%" },
  { key: "owner", label: "Owner", icon: colIcon(UserIcon), type: "text", width: "12%" },
  { key: "value", label: "Value", icon: colIcon(CurrencyIcon), type: "number", width: "12%" },
  { key: "stage", label: "Stage", icon: colIcon(ChartColumnIcon), type: "tag", width: "12%" },
  { key: "contact", label: "Last contact", icon: colIcon(Calendar03Icon), type: "text" },
];

const companyRows = (companies: CrmCompany[]): Row[] =>
  companies.map((c) => ({
    id: c.id,
    company: c.name,
    logo: <CompanyLogo id={c.id} name={c.name} />,
    category: c.category,
    domain: c.domain ? (/^https?:\/\//.test(c.domain) ? c.domain : `https://${c.domain}`) : "",
    owner: c.owner,
    value: isNumber(c.value) ? c.value : "",
    stage: c.stage,
    contact: c.contact,
  }));

const tagTones: Record<string, string> = {
  Productivity: "gray",
  Planning: "blue",
  Design: "pink",
  Payments: "violet",
  "E-commerce": "amber",
  "Developer Tools": "gray",
  CRM: "blue",
  New: "gray",
  Qualified: "blue",
  Proposal: "violet",
  Negotiation: "amber",
  Won: "green",
  Lost: "pink",
  Founder: "violet",
  "Head of Ops": "gray",
  "VP Sales": "blue",
  Procurement: "amber",
  "Head of Design": "pink",
  Team: "gray",
  Business: "blue",
  Enterprise: "violet",
  Healthy: "green",
  Watch: "amber",
  "At risk": "pink",
};

const views: { label: CrmView; logo: string }[] = [
  { label: "Company CRM", logo: "hubspot" },
  { label: "Deals", logo: "stripe" },
  { label: "Contacts", logo: "airtable" },
  { label: "Renewals", logo: "notion" },
];

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const formatUsd = (value: number) => usd.format(value);

const dealColumns: Column[] = [
  { key: "deal", label: "Deal", icon: colIcon(TextAlignLeftIcon), type: "title", width: "22%" },
  { key: "stage", label: "Stage", icon: colIcon(ChartColumnIcon), type: "tag", width: "13%" },
  { key: "amount", label: "Amount", icon: colIcon(CurrencyIcon), type: "number", width: "13%", format: formatUsd },
  { key: "chance", label: "Probability", icon: colIcon(Target02Icon), type: "number", width: "12%", format: (v) => `${v}%` },
  { key: "close", label: "Close date", icon: colIcon(Calendar03Icon), type: "text", width: "13%" },
  { key: "owner", label: "Owner", icon: colIcon(UserIcon), type: "text" },
];

const chanceByStage: Record<string, number> = { New: 10, Qualified: 30, Proposal: 50, Negotiation: 70, Won: 100, Lost: 0 };
const closeDates = ["Apr 12", "Apr 30", "Mar 2", "May 15", "Jun 1", "Apr 18", "May 3", "Jun 20", "Feb 28", "Apr 25"];

const dealRows = (companies: CrmCompany[]): Row[] =>
  companies.map((c, i) => ({
    id: `deal-${c.id}`,
    deal: `${c.name} – ${c.value >= 50000 ? "Enterprise" : "Team"} plan`,
    logo: <CompanyLogo id={c.id} name={c.name} />,
    stage: c.stage,
    amount: isNumber(c.value) ? c.value : "",
    chance: chanceByStage[c.stage] ?? "",
    close: closeDates[i % closeDates.length],
    owner: c.owner,
  }));

const contactColumns: Column[] = [
  { key: "name", label: "Name", icon: colIcon(UserIcon), type: "title", width: "18%" },
  { key: "company", label: "Company", icon: colIcon(Building03Icon), type: "text", width: "14%" },
  { key: "role", label: "Role", icon: colIcon(Tag01Icon), type: "tag", width: "16%" },
  { key: "email", label: "Email", icon: colIcon(Link01Icon), type: "text", width: "22%" },
  { key: "owner", label: "Owner", icon: colIcon(UserMultipleIcon), type: "text", width: "13%" },
  { key: "contact", label: "Last contact", icon: colIcon(Calendar03Icon), type: "text" },
];

const contactNames = [
  "Nina Hartmann",
  "Omar Haddad",
  "Sofia Lind",
  "Daniel Okafor",
  "Clara Wenzel",
  "Ravi Mehta",
  "Elena Rossi",
  "Jakob Berg",
  "Mei Tanaka",
  "Lucas Moreau",
];
const roles = ["Founder", "Head of Ops", "VP Sales", "Procurement", "Head of Design"];

const contactRows = (companies: CrmCompany[]): Row[] =>
  companies.map((c, i) => {
    const name = contactNames[i % contactNames.length];
    return {
      id: `contact-${c.id}`,
      name,
      logo: (
        <span className="ui-as-crm__avatar" aria-hidden="true">
          {name
            .split(" ")
            .map((part) => firstGrapheme(part))
            .join("")
            .slice(0, 2)
            .toUpperCase()}
        </span>
      ),
      company: c.name,
      role: roles[i % roles.length],
      email: c.domain ? `${name.split(" ")[0].toLowerCase()}@${c.domain.replace(/^https?:\/\//, "")}` : "",
      owner: c.owner,
      contact: c.contact,
    };
  });

const renewalColumns: Column[] = [
  { key: "account", label: "Account", icon: colIcon(TextAlignLeftIcon), type: "title", width: "18%" },
  { key: "plan", label: "Plan", icon: colIcon(Tag01Icon), type: "tag", width: "13%" },
  { key: "seats", label: "Seats", icon: colIcon(UserMultipleIcon), type: "number", width: "10%" },
  { key: "arr", label: "ARR", icon: colIcon(CurrencyIcon), type: "number", width: "14%", format: formatUsd },
  { key: "renews", label: "Renews", icon: colIcon(Calendar03Icon), type: "text", width: "14%" },
  { key: "health", label: "Health", icon: colIcon(AnalyticsIcon), type: "tag", width: "13%" },
  { key: "owner", label: "Owner", icon: colIcon(UserIcon), type: "text" },
];

const renewDates = ["May 1", "Jun 14", "Jul 3", "Aug 22", "Sep 9", "Oct 1", "Nov 18", "Dec 5", "Jan 12", "Feb 2"];
const healths = ["Healthy", "Healthy", "At risk", "Healthy", "Watch"];

const renewalRows = (companies: CrmCompany[]): Row[] =>
  companies.map((c, i) => ({
    id: `renewal-${c.id}`,
    account: c.name,
    logo: <CompanyLogo id={c.id} name={c.name} />,
    plan: c.value >= 50000 ? "Enterprise" : c.value >= 15000 ? "Business" : "Team",
    seats: isNumber(c.value) ? Math.max(5, Math.round(c.value / 900)) : "",
    arr: isNumber(c.value) ? c.value : "",
    renews: renewDates[i % renewDates.length],
    health: healths[i % healths.length],
    owner: c.owner,
  }));

/** Arrow keys, Home and End move between the view tabs and select them */
const onTabsKeyDown = (event: KeyboardEvent<HTMLElement>) => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
  const index = tabs.indexOf(document.activeElement as HTMLElement);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? tabs.length - 1
        : (index + (event.key === "ArrowLeft" ? -1 : 1) + tabs.length) % tabs.length;
  event.preventDefault();
  tabs[next]?.focus();
  tabs[next]?.click();
};

const emptyStates: Record<CrmView, { title: string; text: string; action: string; icon: HugeIcon }> = {
  "Company CRM": {
    title: "No companies yet",
    text: "Companies you add or import show up here with owner, stage and value.",
    action: "Add company",
    icon: Building03Icon,
  },
  Deals: {
    title: "No deals yet",
    text: "Deals show up here with their stage and value once you add your first company.",
    action: "Add company",
    icon: CurrencyIcon,
  },
  Contacts: {
    title: "No contacts yet",
    text: "The people you talk to at each company show up here.",
    action: "Add contact",
    icon: UserMultipleIcon,
  },
  Renewals: {
    title: "No renewals coming up",
    text: "Contracts up for renewal show up here with their date and health.",
    action: "Add company",
    icon: RefreshIcon,
  },
};

const noCompanies: CrmCompany[] = [];
const columnsByView: Record<CrmView, Column[]> = {
  "Company CRM": companyColumns,
  Deals: dealColumns,
  Contacts: contactColumns,
  Renewals: renewalColumns,
};

/* Skeleton bar widths: a base width per column type times a factor that varies by row and column */
const skelFactors = [0.82, 0.64, 0.74, 0.56, 0.9, 0.68, 0.78, 0.6, 0.86, 0.7];
const skelBase: Record<Column["type"], number> = { title: 96, tag: 76, link: 104, number: 64, text: 84 };

/** The view's table while loading: its column heads over rows of skeleton bars */
function SkeletonTable({ columns, rows, label, round }: { columns: Column[]; rows: number; label: string; round: boolean }) {
  return (
    <section className="ui-as-crm__skel" aria-label={label}>
      <Loading label={`Loading ${label}`} className="ui-as-crm__skel-scroll">
        <table className="ui-as-crm__skel-table" role="presentation">
          <colgroup>
            <col style={{ width: 40 }} />
            {columns.map((col) => (
              <col key={col.key} style={col.width ? { width: col.width } : undefined} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className="ui-as-crm__skel-select" />
              {columns.map((col) => (
                <th key={col.key}>
                  <span className="ui-as-crm__skel-th">
                    {col.icon && <span className="ui-as-crm__skel-icon">{col.icon}</span>}
                    <span className="ui-as-crm__skel-label">{col.label}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, r) => (
              <tr key={r} data-skel="">
                <td className="ui-as-crm__skel-select" />
                {columns.map((col, c) => {
                  const width = Math.round(skelBase[col.type ?? "text"] * skelFactors[(r + c * 3) % skelFactors.length]);
                  return (
                    <td key={col.key}>
                      {col.type === "title" ? (
                        <span className="ui-as-crm__skel-line ui-as-crm__skel-name">
                          <Skeleton width={16} height={16} radius={round ? "50%" : 5} />
                          <Skeleton width={width} height={10} />
                        </span>
                      ) : col.type === "tag" ? (
                        <Skeleton width={width} height={20} radius={5} />
                      ) : (
                        <span className="ui-as-crm__skel-line">
                          <Skeleton width={width} height={10} />
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Loading>
      <div className="ui-as-crm__skel-foot" />
    </section>
  );
}

const pathViews: [string, HugeIcon][] = [
  ["Head of Sales", ChartLineIcon],
  ["Account executive", Briefcase01Icon],
  ["Partner manager", UserGroupIcon],
];

export function CrmScreen({ companies = sampleCompanies, loading, empty, onAdd, ...shell }: CrmScreenProps) {
  const list = empty && !loading ? noCompanies : companies;
  const [view, setView] = useState<CrmView>(views[0].label);
  const [starred, setStarred] = useState(false);
  const [pathView, setPathView] = useState("Head of Sales");
  const [toast, showToast] = useToast();

  /* Selecting a tab scrolls the tab row (when it overflows) so the tab sits fully in view */
  const selectTab = (label: CrmView, event: MouseEvent<HTMLButtonElement>) => {
    setView(label);
    const tab = event.currentTarget;
    const row = tab.closest<HTMLElement>(".ui-as-crm__tabs");
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const left = Math.min(tab.offsetLeft - 14, Math.max(row.scrollLeft, tab.offsetLeft + tab.offsetWidth + 14 - row.clientWidth));
    row.scrollTo({ left, behavior: "smooth" });
  };

  const tables: Record<CrmView, { icon: HugeIcon; rows: (companies: CrmCompany[]) => Row[] }> = {
    "Company CRM": { icon: Table01Icon, rows: companyRows },
    Deals: { icon: CurrencyIcon, rows: dealRows },
    Contacts: { icon: UserMultipleIcon, rows: contactRows },
    Renewals: { icon: RefreshIcon, rows: renewalRows },
  };

  let content: ReactNode;
  if (loading) {
    content = (
      <SkeletonTable
        columns={columnsByView[view] ?? companyColumns}
        rows={Math.max(1, list.length || sampleCompanies.length)}
        label={view}
        round={view === "Contacts"}
      />
    );
  } else if (!list.length) {
    const state = emptyStates[view] ?? emptyStates["Company CRM"];
    content = (
      <EmptyState
        bare
        icon={state.icon}
        title={state.title}
        text={state.text}
        action={
          <Button
            variant="secondary"
            size="sm"
            icon={<Icon icon={PlusSignIcon} size={15} />}
            onClick={() => (onAdd ? onAdd(view) : showToast(`${state.action.replace("Add ", "New ")} added`))}
          >
            {state.action}
          </Button>
        }
      />
    );
  } else {
    const table = tables[view];
    content = (
      <DataTable
        title={view}
        icon={<Icon icon={table.icon} size={16} />}
        columns={columnsByView[view]}
        rows={table.rows(list)}
        tagTones={tagTones}
      />
    );
  }

  return (
    <AppShell active="Companies" nav={nav} groups={groups} {...shell}>
      <div className="ui-as-crm">
        <header className="ui-as-crm__top">
          <span className="ui-as-crm__path">
            <Icon icon={Folder01Icon} size={15} />
            <span>Sales</span>
            <i>/</i>
            <ShellMenu
              title="Views"
              items={pathViews.map(([label, icon]) => ({
                label,
                icon,
                checked: label === pathView,
                onSelect: () => setPathView(label),
              }))}
              trigger={({ open, toggle }) => (
                <button type="button" className="ui-as-crm__view" aria-expanded={open} onClick={toggle}>
                  {pathView}
                  <Icon icon={ArrowDown01Icon} size={13} />
                </button>
              )}
            />
          </span>
          <button
            type="button"
            className="ui-as-icon-btn ui-as-crm__star"
            aria-label={starred ? "Remove from favorites" : "Add to favorites"}
            aria-pressed={starred}
            onClick={() => {
              setStarred((on) => !on);
              showToast(starred ? "Removed from favorites" : "Added to favorites");
            }}
          >
            <Icon icon={StarIcon} size={15} />
          </button>
        </header>
        <nav className="ui-as-crm__tabs" aria-label="Open views">
          <button type="button" className="ui-as-icon-btn" aria-label="New view" onClick={() => showToast("New views are coming soon")}>
            <Icon icon={FileAddIcon} size={16} />
          </button>
          <button type="button" className="ui-as-icon-btn" aria-label="All views" onClick={() => showToast("All views are coming soon")}>
            <Icon icon={GridViewIcon} size={16} />
          </button>
          <span className="ui-as-crm__sep" />
          <span className="ui-as-crm__tablist" role="tablist" aria-label="Views" onKeyDown={onTabsKeyDown}>
            {views.map((v) => (
              <button
                key={v.label}
                type="button"
                role="tab"
                id={`ui-as-crm-tab-${v.logo}`}
                className="ui-as-crm__tab"
                aria-selected={view === v.label}
                aria-controls="ui-as-crm-panel"
                tabIndex={view === v.label ? 0 : -1}
                onClick={(event) => selectTab(v.label, event)}
              >
                <TabLogo id={v.logo} />
                {v.label}
              </button>
            ))}
          </span>
        </nav>
        <div
          key={view}
          className="ui-as-crm__table"
          role="tabpanel"
          id="ui-as-crm-panel"
          aria-labelledby={`ui-as-crm-tab-${views.find((v) => v.label === view)?.logo}`}
        >
          {content}
        </div>
      </div>
      {toast}
    </AppShell>
  );
}
