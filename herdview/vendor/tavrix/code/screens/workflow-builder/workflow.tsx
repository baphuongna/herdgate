/* eslint-disable @typescript-eslint/ban-ts-comment, react-hooks/exhaustive-deps, react-hooks/set-state-in-effect, react-hooks/refs, react-hooks/immutability, prefer-const, @typescript-eslint/no-unused-expressions, react/display-name, jsx-a11y/role-supports-aria-props --
   kept exactly as upstream wrote it so the builder behaves the same; measured against the upstream site. */
// @ts-nocheck -- faithful conversion of upstream's minified workflow-builder chunk (~120 KB of JS); the typed API is in ./index.tsx.
/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Select } from "../../components/select";
import { Switch } from "../../components/switch";
import { TextArea } from "../../components/text-area";
import { TextField } from "../../components/text-field";
import {
  AppShell,
  EmptyState,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  Spinner,
  rovingKey,
  useToast,
  SettingsIcon,
  UserAdd01Icon,
  Table01Icon,
  Plug01Icon,
  DashboardSquare02Icon,
  Book02Icon,
  UserMultiple02Icon,
} from "../app-shell";
import {
  Link01Icon as LinkIcon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  SidebarLeftIcon_r as CancelIcon,
  Clock01Icon,
  Delete02Icon,
  Folder01Icon,
  Globe02Icon,
  PlusSignIcon,
  Search01Icon,
  Tick02Icon,
} from "../app-shell/icons";
import {
  AiBrain01Icon,
  Alert02Icon,
  Building03Icon,
  CalculatorIcon,
  CheckmarkBadge01Icon,
  CodeIcon,
  CommentAddIcon,
  CursorIcon,
  DatabaseIcon,
  FileScriptIcon,
  FileUploadIcon,
  FitToScreenIcon,
  FlashIcon,
  GitCompareIcon,
  GitForkIcon,
  GitMergeIcon,
  HourglassIcon,
  Mail01Icon,
  MinusSignIcon,
  Notification03Icon,
  PlayCircleIcon,
  PlayIcon,
  RepeatIcon,
  Rocket01Icon,
  SparklesIcon,
  StopCircleIcon,
  TemplatesIcon,
  VariablesIcon,
  WebhookIcon,
  WorkflowSquare01Icon,
} from "./icons";

const workflowNav = [
    {
      label: "Workflows",
      icon: WorkflowSquare01Icon,
    },
    {
      label: "Runs",
      icon: PlayCircleIcon,
      count: 3,
    },
    {
      label: "Templates",
      icon: TemplatesIcon,
    },
    {
      label: "Integrations",
      icon: Plug01Icon,
    },
    {
      label: "Variables",
      icon: VariablesIcon,
    },
    {
      label: "Data tables",
      icon: Table01Icon,
    },
  ],
  workflowGroups = [
    {
      label: "Workspace",
      items: [
        {
          label: "Knowledge",
          icon: Book02Icon,
        },
        {
          label: "Settings",
          icon: SettingsIcon,
        },
      ],
    },
  ],
  samplePalette = [
    {
      id: "triggers",
      label: "Triggers",
      items: [
        {
          type: "signup",
          label: "New signup",
          kind: "trigger",
          icon: UserAdd01Icon,
          sub: "[auth.user_created]",
          description: "Starts a run when someone creates an account.",
        },
        {
          type: "upload",
          label: "Document upload",
          kind: "trigger",
          icon: FileUploadIcon,
          sub: "[storage.upload]",
          description: "Starts a run when a file lands in a folder or a form.",
        },
        {
          type: "schedule",
          label: "Schedule",
          kind: "trigger",
          icon: Calendar03Icon,
          sub: "[cron]",
          description: "Starts a run at set times, e.g. every Monday at 9:00.",
        },
        {
          type: "hook-in",
          label: "Webhook",
          kind: "trigger",
          icon: WebhookIcon,
          sub: "[POST /hooks]",
          description: "Starts a run when another app calls its URL.",
        },
      ],
    },
    {
      id: "tools",
      label: "Tools",
      items: [
        {
          type: "agent",
          label: "AI Agent",
          kind: "agent",
          icon: AiBrain01Icon,
          sub: "[agent.run]",
          description: "Reads the run's data and decides, writes or calls tools with a model.",
        },
        {
          type: "http",
          label: "HTTP request",
          kind: "tool",
          icon: Globe02Icon,
          sub: "[http.get]",
          description: "Calls any API and passes its answer on.",
        },
        {
          type: "calc",
          label: "Calculation",
          kind: "tool",
          icon: CalculatorIcon,
          sub: "[math.eval]",
          description: "Works out a value from the run's data.",
        },
        {
          type: "parser",
          label: "File parser",
          kind: "tool",
          icon: FileScriptIcon,
          sub: "[file.parse]",
          description: "Turns a PDF, sheet or document into fields.",
        },
        {
          type: "validate",
          label: "Validation",
          kind: "tool",
          icon: CheckmarkBadge01Icon,
          sub: "[schema.check]",
          description: "Checks the data against rules and stops bad input.",
        },
      ],
    },
    {
      id: "logic",
      label: "Logic",
      items: [
        {
          type: "branch",
          label: "Branch",
          kind: "logic",
          icon: GitForkIcon,
          sub: "[if / else]",
          description: "Sends the run one way or the other, by a condition.",
        },
        {
          type: "merge",
          label: "Merge",
          kind: "logic",
          icon: GitMergeIcon,
          sub: "[merge.all]",
          description: "Waits for several paths and joins their data.",
        },
        {
          type: "wait",
          label: "Wait",
          kind: "logic",
          icon: HourglassIcon,
          sub: "[delay]",
          description: "Pauses the run for a while, or until a set time.",
        },
        {
          type: "loop",
          label: "Loop",
          kind: "logic",
          icon: RepeatIcon,
          sub: "[for.each]",
          description: "Runs the next steps once for every item in a list.",
        },
      ],
    },
    {
      id: "actions",
      label: "Actions",
      items: [
        {
          type: "database",
          label: "Database",
          kind: "action",
          icon: DatabaseIcon,
          sub: "[record.insert]",
          description: "Creates or updates a record in one of your data tables.",
        },
        {
          type: "notify",
          label: "Notification",
          kind: "action",
          icon: Notification03Icon,
          sub: "[notify.send]",
          description: "Posts a message to a channel or a person.",
        },
        {
          type: "email",
          label: "Send email",
          kind: "action",
          icon: Mail01Icon,
          sub: "[email.send]",
          description: "Sends an email from one of your templates.",
        },
        {
          type: "hook-out",
          label: "Webhook call",
          kind: "action",
          icon: LinkIcon,
          sub: "[POST url]",
          description: "Sends the run's data to a webhook URL, then ends the run.",
        },
        {
          type: "end",
          label: "End",
          kind: "action",
          icon: StopCircleIcon,
          sub: "[end]",
          description: "Ends the run here.",
        },
      ],
    },
  ],
  sampleNodes = [
    {
      id: "n1",
      type: "signup",
      title: "New signup",
      description: "When a user signs up",
      x: 0,
      y: 0,
      config: {
        source: "Sign-up form",
        active: true,
      },
    },
    {
      id: "n2",
      type: "upload",
      title: "Document upload",
      description: "When a contract is uploaded",
      x: 330,
      y: 0,
      config: {
        fileMode: "specific",
        exts: [".pdf", ".docx"],
        active: true,
      },
    },
    {
      id: "n3",
      type: "agent",
      title: "Classify customer",
      description: "Classifies plan and size",
      x: 0,
      y: 150,
      config: {
        model: "Auto",
        instructions:
          "Read the signup and the company domain. Decide the segment – Startup, Mid-market or Enterprise – and say why in one line.",
        tools: ["CRM lookup", "Web search"],
      },
    },
    {
      id: "n4",
      type: "http",
      title: "Enrich company",
      description: "Looks the company up by its domain",
      x: 0,
      y: 300,
      config: {
        method: "GET",
        url: "https://api.clearbit.com/v2/companies/find?domain={{user.domain}}",
      },
    },
    {
      id: "n5",
      type: "branch",
      title: "Branch",
      description: "Pro plans go to sales",
      x: 0,
      y: 450,
      config: {
        conditions: [
          {
            field: "customer.plan",
            op: "equals",
            value: "Pro",
          },
        ],
      },
    },
    {
      id: "n6",
      type: "notify",
      title: "Notify team",
      description: "#sales on Slack",
      x: -160,
      y: 600,
      config: {
        channel: "#sales",
        message: "New Pro signup: {{user.name}} from {{company.name}}",
      },
    },
    {
      id: "n7",
      type: "database",
      title: "Create record",
      description: "Adds the customer",
      x: 160,
      y: 600,
      config: {
        table: "customers",
        operation: "Insert",
      },
    },
  ],
  sampleEdges = [
    {
      id: "e1",
      from: "n1",
      port: "out",
      to: "n3",
    },
    {
      id: "e2",
      from: "n3",
      port: "out",
      to: "n4",
    },
    {
      id: "e3",
      from: "n4",
      port: "out",
      to: "n5",
    },
    {
      id: "e4",
      from: "n5",
      port: "yes",
      to: "n6",
    },
    {
      id: "e5",
      from: "n5",
      port: "no",
      to: "n7",
    },
  ],
  samplePayload = {
    user: {
      id: "usr_8f2k41",
      name: "Ada Brooks",
      email: "ada@brightline.io",
      domain: "brightline.io",
    },
    customer: {
      plan: "Pro",
      seats: 12,
    },
    signed_up_at: "2026-11-05T09:41:12.084Z",
  },
  stepCosts = {
    signup: {
      ms: 11,
      credits: 0.1,
    },
    agent: {
      ms: 1420,
      credits: 2.4,
    },
    http: {
      ms: 318,
      credits: 0.5,
    },
    branch: {
      ms: 2,
      credits: 0,
    },
    notify: {
      ms: 204,
      credits: 0.2,
    },
    database: {
      ms: 38,
      credits: 0.3,
    },
  },
  kindLabels = {
    trigger: "Trigger",
    agent: "Agent",
    tool: "Tool",
    logic: "Logic",
    action: "Action",
  },
  paletteItems = samplePalette.flatMap((e) => e.items),
  specOf = (e) =>
    paletteItems.find((t) => t.type === e.type) ?? {
      type: e.type,
      label: e.type,
      kind: "tool",
      icon: Globe02Icon,
      sub: "",
      description: "",
    },
  triggerSources = [
    {
      label: "Sign-up form",
      icon: UserAdd01Icon,
    },
    {
      label: "Upload form",
      icon: FileUploadIcon,
    },
    {
      label: "Shared folder",
      icon: Folder01Icon,
    },
    {
      label: "Email inbox",
      icon: Mail01Icon,
    },
  ],
  fileExtensions = [
    ".pdf",
    ".doc",
    ".docx",
    ".txt",
    ".rtf",
    ".odt",
    ".csv",
    ".xls",
    ".xlsx",
    ".png",
    ".jpg",
    ".svg",
    ".json",
    ".xml",
    ".zip",
    ".eml",
  ],
  agentModels = [
    {
      label: "Auto",
      description: "Picks the best model for each step",
      icon: SparklesIcon,
    },
    {
      label: "Fast",
      description: "Short answers, lowest cost",
      icon: FlashIcon,
    },
    {
      label: "Reasoning",
      description: "Thinks longer on hard calls",
      icon: AiBrain01Icon,
    },
  ],
  agentTools = ["CRM lookup", "Web search", "Send email", "Calculator"],
  httpMethods = ["GET", "POST", "PUT", "DELETE"],
  NODE_W = 272,
  NODE_H = 110,
  HEAD_H = 26,
  FOOT_H = 34,
  clamp = (e, t, n) => Math.min(n, Math.max(t, e)),
  snap = (e) => Math.round(e / 10) * 10,
  portsOf = (e) =>
    e.type === "end"
      ? []
      : e.type === "branch"
        ? [
            {
              id: "yes",
              label: "Yes",
              dx: 80,
            },
            {
              id: "no",
              label: "No",
              dx: 192,
            },
          ]
        : [
            {
              id: "out",
              dx: NODE_W / 2,
            },
          ],
  inPoint = (e) => ({
    x: e.x + NODE_W / 2,
    y: e.y,
  }),
  outPoint = (e, t) => ({
    x: e.x + t.dx,
    y: e.y + NODE_H,
  }),
  canReceive = (e) => specOf(e).kind !== "trigger",
  edgePath = (e, t, n, r) => {
    let i = Math.max(28, Math.abs(r - t) / 2);
    return `M${e} ${t} C${e} ${t + i} ${n} ${r - i} ${n} ${r}`;
  },
  edgePointAt = (e, t, n, r, i) => {
    let a = Math.max(28, Math.abs(r - t) / 2),
      o = 1 - i,
      s = (e, t, n, r) => o * o * o * e + 3 * o * o * i * t + 3 * o * i * i * n + i * i * i * r;
    return {
      x: s(e, e, n, n),
      y: s(t, t + a, r - a, r),
    };
  },
  defaultConfig = (e) =>
    e.kind === "trigger"
      ? {
          active: true,
          fileMode: "all",
          exts: [],
        }
      : e.kind === "agent"
        ? {
            model: "Auto",
            instructions: "",
            tools: [],
          }
        : e.type === "http"
          ? {
              method: "GET",
              url: "",
            }
          : e.type === "branch"
            ? {
                conditions: [
                  {
                    field: "customer.plan",
                    op: "equals",
                    value: "",
                  },
                ],
              }
            : {},
  isSetUp = (e) => specOf(e).kind !== "trigger" || !!e.config?.source,
  opSymbols = {
    equals: "=",
    not: "≠",
    contains: "contains",
  },
  stripScheme = (e) => e.replace(/^https?:\/\//, ""),
  nodeDetail = (e, t, n) => {
    let r = specOf(e),
      i = e.config ?? {},
      a = e.description?.trim() || r.description.replace(/\.$/, ""),
      o = (e.sub ?? r.sub).replace(/^\[|\]$/g, ""),
      s = (e) => {
        let n = t.find((t) => t.id === e);
        return n ? n.title || specOf(n).label : "…";
      };
    if (r.kind === "trigger") {
      if (r.type === "upload") {
        let t = i.fileMode === "specific" && i.exts?.length ? i.exts : ["Any file"];
        return isSetUp(e)
          ? {
              text: a,
              files: t,
            }
          : {
              text: "Choose where events come from",
              files: t,
              warn: true,
            };
      }
      let t = i.source;
      return isSetUp(e)
        ? {
            text: a,
            mono: [o, t].filter(Boolean).join(" · "),
          }
        : {
            text: "Choose where events come from",
            mono: [o, t].filter(Boolean).join(" · "),
            warn: true,
          };
    }
    if (r.kind === "agent")
      return {
        text: a,
        chips: [i.model ?? "Auto", ...(i.tools ?? [])],
      };
    if (r.type === "http")
      return {
        text: a,
        mono: i.url ? `${i.method ?? "GET"} ${stripScheme(i.url)} · 3 fields` : `${i.method ?? "GET"} – no URL yet`,
      };
    if (r.type === "branch") {
      let t = i.conditions?.[0],
        r = (t) => s(n.find((n) => n.from === e.id && n.port === t)?.to);
      return {
        text: t ? `${t.field.split(".").pop()} ${opSymbols[t.op] ?? t.op} ${t.value || "…"}` : "No condition yet",
        mono: `Yes → ${r("yes")} · No → ${r("no")}`,
      };
    }
    return r.type === "database"
      ? {
          text: a,
          mono: `${(i.table ?? "table").toLowerCase()} · ${(i.operation ?? "insert").toLowerCase()}`,
        }
      : r.type === "notify"
        ? {
            text: e.description?.trim() || (i.channel ? `${i.channel} on Slack` : a),
            mono: i.message || "No message yet",
          }
        : r.type === "email"
          ? {
              text: i.channel ? `To ${i.channel}` : a,
              mono: i.message || "No message yet",
            }
          : {
              text: a,
              mono: o,
            };
  },
  slugify = (e) =>
    e
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "node",
  TRAVEL_MS = 520,
  STEP_MS = 1500,
  reducedMotion = () => typeof window < "u" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  planRun = (e, t, n = {}) => {
    let r = e.find((e) => specOf(e).kind === "trigger" && isSetUp(e) && e.config?.active !== false);
    if (!r) return [];
    let i = [],
      a = new Set(),
      o = false,
      s = (r, c) => {
        if (a.has(r.id) || o) return;
        a.add(r.id);
        let l = specOf(r),
          u = stepCosts[r.type] ?? {
            ms: 24,
            credits: 0.1,
          },
          d = n[r.id] ?? {};
        if (
          (i.push({
            node: r.id,
            title: r.title.trim() || l.label,
            kind: l.kind,
            ms: d.ms ?? u.ms,
            credits: d.credits ?? u.credits,
            via: c,
            error: d.error,
          }),
          d.error)
        )
          return void (o = true);
        let f = t.filter((e) => e.from === r.id && (r.type !== "branch" || e.port === "yes"));
        for (let t of f) {
          let n = e.find((e) => e.id === t.to);
          n && s(n, t.id);
        }
      };
    return (s(r), i);
  },
  formatMs = (e) => {
    if (!Number.isFinite(e) || e < 0) return "–";
    // Local fix: upstream compares before rounding, so 999.6 ms read "1000ms" and 59,996 ms "60.00s"
    if (e < 999.5) return `${Math.round(e)}ms`;
    if (e < 59995) return `${(e / 1e3).toFixed(2)}s`;
    let t = Math.round(e / 1e3);
    if (t < 3600) return `${Math.floor(t / 60)}m ${String(t % 60).padStart(2, "0")}s`;
    let n = Math.round(t / 60);
    return n < 1440
      ? `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, "0")}m`
      : `${intFormat.format(Math.floor(n / 1440))}d ${Math.floor((n % 1440) / 60)}h`;
  },
  intFormat = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }),
  creditFormat = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
  usdFormat = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }),
  formatCredits = (e) => (Number.isFinite(e) ? `${creditFormat.format(e)} ${e === 1 ? "credit" : "credits"}` : "–"),
  formatUsd = (e) => (Number.isFinite(e) ? `≈ ${usdFormat.format(e / 100)}` : ""),
  plural = (e, t, n) => `${intFormat.format(e)} ${e === 1 ? t : n}`,
  segmenter =
    typeof Intl < "u" && "Segmenter" in Intl
      ? new Intl.Segmenter(undefined, {
          granularity: "grapheme",
        })
      : null,
  firstLetter = (e) => {
    let t = e.trim();
    return t
      ? (
          (segmenter ? segmenter.segment(t)[Symbol.iterator]().next().value?.segment : Array.from(t)[0]) ?? ""
        ).toUpperCase()
      : "";
  },
  RunSpinner = () => <Spinner className="ui-wf-spin" />,
  DoneMark = () => (
    <span className="ui-wf-done" aria-hidden="true">
      <Icon icon={Tick02Icon} size={10} stroke={2.4} />
    </span>
  ),
  FailedMark = () => (
    <span className="ui-wf-done" data-failed aria-hidden="true">
      <Icon icon={CancelIcon} size={10} stroke={2.4} />
    </span>
  ),
  KindBadge = ({ kind: e }) => <span className="ui-wf-badge">{kindLabels[e]}</span>,
  middleTruncate = (e, t = 28) => {
    if (e.length <= t) return e;
    let n = Math.min(12, Math.floor(t / 2.5));
    return `${e.slice(0, t - n - 1).trimEnd()}…${e.slice(-n)}`;
  },
  DocGlyph = () => (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z"
        fill="currentColor"
        opacity="0.45"
      />
      <path d="M7.2 1v1.8c0 .55.45 1 1 1H10Z" fill="currentColor" />
      <path d="M4 6.6h4M4 8.6h2.6" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  ),
  SheetGlyph = () => (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z"
        fill="currentColor"
        opacity="0.45"
      />
      <path d="M7.2 1v1.8c0 .55.45 1 1 1H10Z" fill="currentColor" />
      <rect x="3.4" y="5.6" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
      <rect x="6.3" y="5.6" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
      <rect x="3.4" y="7.8" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
      <rect x="6.3" y="7.8" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
    </svg>
  ),
  AnyFileGlyph = () => (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z"
        fill="currentColor"
      />
      <path
        d="M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z"
        fill="currentColor"
        opacity="0.45"
      />
    </svg>
  ),
  fileGlyphFor = (e) => {
    let t = e.includes(".") ? e.slice(e.lastIndexOf(".") + 1).toLowerCase() : "";
    return t ? ["csv", "xls", "xlsx", "ods", "tsv"].includes(t) ? <SheetGlyph /> : <DocGlyph /> : <AnyFileGlyph />;
  };
function FileChip({ name: e, picked: t, disabled: n, onToggle: r }) {
  let i = (
    <>
      {fileGlyphFor(e)}
      <span className="ui-wf-file__name">{middleTruncate(e)}</span>
      {t && <Icon icon={CancelIcon} size={10} stroke={2.2} />}
    </>
  );
  return r ? (
    <button
      type="button"
      className="ui-wf-file"
      aria-pressed={!!t}
      aria-label={`${e}${t ? ", picked" : ""}`}
      title={e}
      disabled={n}
      onClick={r}
    >
      {i}
    </button>
  ) : (
    <span className="ui-wf-file" data-picked={t || undefined} title={e}>
      {i}
    </span>
  );
}
const trapTab = (e) => {
    if (e.key !== "Tab") return;
    let t = [
      ...e.currentTarget.querySelectorAll(
        'button:not(:disabled), input:not([type="hidden"]), textarea, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((e) => e.offsetParent !== null || e.matches(".ui-swc__input"));
    if (!t.length) return;
    let n = t[0],
      r = t[t.length - 1];
    e.shiftKey && (document.activeElement === n || document.activeElement === e.currentTarget)
      ? (e.preventDefault(), r.focus())
      : !e.shiftKey && document.activeElement === r && (e.preventDefault(), n.focus());
  },
  isTypingTarget = (e) =>
    e instanceof HTMLElement && !!e.closest("input, textarea, select, [contenteditable], .ui-as-popover");
export function WorkflowBuilder({
  workspace = "Northwind",
  project = "Customer onboarding",
  nodes: initialNodes = sampleNodes,
  edges: initialEdges = sampleEdges,
  palette = samplePalette,
  branch = "Main",
  comments: initialComments = [],
  stepResults = {},
  labels = {},
  loading = false,
  empty = false,
  ...shellProps
}) {
  let isEmpty = empty && !loading,
    [nodes, setNodes] = useState(() => (isEmpty ? [] : initialNodes)),
    [edges, setEdges] = useState(() => (isEmpty ? [] : initialEdges)),
    [view, setView] = useState({
      x: 80,
      y: 120,
      k: 1,
    }),
    viewRef = useRef(view);
  viewRef.current = view;
  let [size, setSize] = useState({
      w: 0,
      h: 0,
      root: 0,
    }),
    [narrow, setNarrow] = useState(false),
    [paletteOpen, setPaletteOpen] = useState(true),
    [tool, setTool] = useState("select"),
    [spaceHeld, setSpaceHeld] = useState(false),
    [panning, setPanning] = useState(false),
    [selected, setSelected] = useState(null),
    [settingsId, setSettingsId] = useState(null),
    [picker, setPicker] = useState(null),
    [comments, setComments] = useState(() =>
      (isEmpty ? [] : initialComments).map((e) => ({
        ...e,
        open: false,
        posted: true,
      })),
    ),
    [tip, setTip] = useState(null),
    [runOpen, setRunOpen] = useState(false),
    [runHeight, setRunHeight] = useState(280),
    [runResizing, setRunResizing] = useState(false),
    [runTab, setRunTab] = useState("Runs"),
    [runs, setRuns] = useState([]),
    [selectedEdge, setSelectedEdge] = useState(null),
    [wire, setWire] = useState(null),
    [dragItem, setDragItem] = useState(null),
    [toast, announce] = useToast(),
    rootRef = useRef(null),
    areaRef = useRef(null),
    viewportRef = useRef(null),
    settingsRef = useRef(null),
    gestureRef = useRef(null),
    pointersRef = useRef(new Map()),
    wheelOwnedRef = useRef(false),
    undoRef = useRef([]),
    nextIdRef = useRef(Math.max(0, ...initialNodes.map((e) => Number(e.id.replace(/\D/g, "")) || 0)) + 1),
    focusSettingsRef = useRef(false),
    fittedRef = useRef(false),
    narrowRef = useRef(false),
    screenScale = () => {
      let e = viewportRef.current;
      return (e && e.getBoundingClientRect().width / e.offsetWidth) || 1;
    },
    toLocal = (e, t) => {
      let n = viewportRef.current?.getBoundingClientRect(),
        r = screenScale();
      return n
        ? {
            x: (e - n.left) / r,
            y: (t - n.top) / r,
          }
        : {
            x: 0,
            y: 0,
          };
    },
    toWorld = (e, t = viewRef.current) => ({
      x: (e.x - t.x) / t.k,
      y: (e.y - t.y) / t.k,
    }),
    focusNode = (e) =>
      requestAnimationFrame(() =>
        rootRef.current?.querySelector(`[data-node="${e}"]`)?.focus({
          preventScroll: true,
        }),
      );
  useLayoutEffect(() => {
    let e = rootRef.current,
      t = viewportRef.current;
    if (!e || !t) return;
    let n = () => {
      let n = e.offsetWidth < 640;
      (n !== narrowRef.current && ((narrowRef.current = n), setNarrow(n), setPaletteOpen(!n)),
        setSize({
          w: t.offsetWidth,
          h: t.offsetHeight,
          root: e.offsetHeight,
        }));
    };
    n();
    let r = new ResizeObserver(n);
    return (r.observe(e), r.observe(t), () => r.disconnect());
  }, []);
  let fitView = (e = nodes, t = false, n) => {
    let r = viewportRef.current?.offsetWidth ?? size.w,
      i = n ?? viewportRef.current?.offsetHeight ?? size.h;
    if (!r || !i) return;
    if (!e.length)
      return setView({
        x: r / 2,
        y: i / 2,
        k: 1,
      });
    let a = Math.min(...e.map((e) => e.x)),
      o = Math.min(...e.map((e) => e.y)) - HEAD_H,
      s = Math.max(...e.map((e) => e.x + NODE_W)),
      c = Math.max(...e.map((e) => e.y + NODE_H + FOOT_H)),
      l = !narrow && paletteOpen ? 236 : 16,
      u = !narrow && settingsId ? 340 : 16,
      d = Math.max(80, r - l - u - 48),
      f = Math.max(80, i - 64 - 72 - 24),
      p = clamp(Math.min(d / (s - a), f / (c - o)), t ? (narrow ? 0.6 : 0.9) : narrow ? 0.5 : 0.2, 1),
      m = (s - a) * p > d,
      g = (c - o) * p > f;
    setView({
      x: (m ? l + 8 : l + 24 + (d - (s - a) * p) / 2) - a * p,
      y: (g ? 64 : 76 + (f - (c - o) * p) / 2) - o * p,
      k: p,
    });
  };
  useLayoutEffect(() => {
    !fittedRef.current && size.w && ((fittedRef.current = true), fitView(nodes, true));
  });
  let [shownEmpty, setShownEmpty] = useState(isEmpty);
  shownEmpty !== isEmpty &&
    (setShownEmpty(isEmpty),
    setNodes(isEmpty ? [] : initialNodes),
    setEdges(isEmpty ? [] : initialEdges),
    setComments(
      (isEmpty ? [] : initialComments).map((e) => ({
        ...e,
        open: false,
        posted: true,
      })),
    ),
    setRuns([]),
    setRunOpen(false),
    setSelected(null),
    setSelectedEdge(null),
    setSettingsId(null),
    setPicker(null),
    setWire(null),
    setDragItem(null));
  let fittedEmptyRef = useRef(isEmpty);
  useLayoutEffect(() => {
    fittedEmptyRef.current !== isEmpty &&
      ((fittedEmptyRef.current = isEmpty),
      (gestureRef.current = null),
      (undoRef.current = []),
      fitView(isEmpty ? [] : initialNodes, true));
  });
  let zoomAt = (e, t) =>
      setView((n) => {
        let r = clamp(n.k * t, 0.2, 2);
        return {
          k: r,
          x: e.x - (e.x - n.x) * (r / n.k),
          y: e.y - (e.y - n.y) * (r / n.k),
        };
      }),
    zoomBy = (e) =>
      zoomAt(
        {
          x: size.w / 2,
          y: size.h / 2,
        },
        e,
      );
  (useEffect(() => {
    let e = viewportRef.current;
    if (!e) return;
    let t = (t) => {
        if (t.ctrlKey || t.metaKey) {
          t.preventDefault();
          let n = e.getBoundingClientRect(),
            r = n.width / e.offsetWidth || 1;
          zoomAt(
            {
              x: (t.clientX - n.left) / r,
              y: (t.clientY - n.top) / r,
            },
            Math.exp(-t.deltaY * 0.01),
          );
          return;
        }
        let n = document.scrollingElement;
        (!wheelOwnedRef.current && n && n.scrollHeight > n.clientHeight + 1) ||
          (t.preventDefault(),
          setView((e) => ({
            ...e,
            x: e.x - t.deltaX,
            y: e.y - t.deltaY,
          })));
      },
      n = () => (wheelOwnedRef.current = false);
    return (
      e.addEventListener("wheel", t, {
        passive: false,
      }),
      e.addEventListener("pointerleave", n),
      () => {
        (e.removeEventListener("wheel", t), e.removeEventListener("pointerleave", n));
      }
    );
  }, []),
    useEffect(() => {
      let e = (e) => {
          e.key !== " " ||
            isTypingTarget(e.target) ||
            (e.target instanceof HTMLElement && e.target.closest("button")) ||
            (rootRef.current?.contains(document.activeElement) && (e.preventDefault(), setSpaceHeld(true)));
        },
        t = (e) => e.key === " " && setSpaceHeld(false),
        n = () => setSpaceHeld(false);
      return (
        document.addEventListener("keydown", e),
        document.addEventListener("keyup", t),
        window.addEventListener("blur", n),
        () => {
          (document.removeEventListener("keydown", e),
            document.removeEventListener("keyup", t),
            window.removeEventListener("blur", n));
        }
      );
    }, []));
  let patchNode = (e, t) =>
      setNodes((n) =>
        n.map((n) =>
          n.id === e
            ? {
                ...n,
                ...t,
              }
            : n,
        ),
      ),
    patchConfig = (e, t) =>
      setNodes((n) =>
        n.map((n) =>
          n.id === e
            ? {
                ...n,
                config: {
                  ...n.config,
                  ...t,
                },
              }
            : n,
        ),
      ),
    freePortOf = (e) => portsOf(e).find((t) => !edges.some((n) => n.from === e.id && n.port === t.id)),
    freeSpot = (e, t, n = nodes) => {
      let r = e;
      for (; n.some((e) => r < e.x + NODE_W + 24 && e.x < r + NODE_W + 24 && Math.abs(e.y - t) < 136);) r += 40;
      return {
        x: snap(r),
        y: snap(t),
      };
    },
    addNode = (e, t = {}) => {
      let n = paletteItems.find((t) => t.type === e);
      if (!n || loading) return;
      let r = `n${nextIdRef.current++}`,
        i = t.from && nodes.find((e) => e.id === t.from?.node),
        a;
      if (t.at)
        a = {
          x: snap(t.at.x),
          y: snap(t.at.y),
        };
      else if (i) {
        let e = portsOf(i).find((e) => e.id === t.from?.port);
        a = freeSpot(i.x + (e?.dx ?? NODE_W / 2) - NODE_W / 2, i.y + NODE_H + HEAD_H + 14);
      } else {
        let e = toWorld({
          x: size.w / 2,
          y: size.h / 2,
        });
        a = freeSpot(e.x - NODE_W / 2, e.y - NODE_H / 2);
      }
      let o = defaultConfig(n);
      (setNodes((t) => [
        ...t,
        {
          id: r,
          type: e,
          title: n.label,
          x: a.x,
          y: a.y,
          config: o,
        },
      ]),
        i &&
          t.from &&
          n.kind !== "trigger" &&
          setEdges((e) => [
            ...e,
            {
              id: `e${r}`,
              from: i.id,
              port: t.from.port,
              to: r,
            },
          ]),
        setSelected(r),
        focusNode(r),
        announce(`${n.label} added`));
    },
    pickFromPalette = (e) => {
      if (justDroppedRef.current) return;
      let t = paletteItems.find((t) => t.type === e),
        n = nodes.find((e) => e.id === selected),
        r = n && freePortOf(n);
      (n && r && t?.kind !== "trigger"
        ? addNode(e, {
            from: {
              node: n.id,
              port: r.id,
            },
          })
        : addNode(e),
        narrow && setPaletteOpen(false));
    },
    removeNode = (e) => {
      let t = nodes.find((t) => t.id === e);
      if (!t) return;
      let n = nodes.indexOf(t);
      (undoRef.current.push({
        node: t,
        edges: edges.filter((t) => t.from === e || t.to === e),
      }),
        setNodes((t) => t.filter((t) => t.id !== e)),
        setEdges((t) => t.filter((t) => t.from !== e && t.to !== e)),
        settingsId === e && setSettingsId(null),
        setSelected(null),
        announce(`${t.title || specOf(t).label} removed · ⌘Z to undo`));
      let r = nodes[n + 1] ?? nodes[n - 1];
      r
        ? focusNode(r.id)
        : requestAnimationFrame(() =>
            viewportRef.current?.focus({
              preventScroll: true,
            }),
          );
    },
    undo = () => {
      let e = undoRef.current.pop();
      e &&
        (setNodes((t) => [...t, e.node]),
        setEdges((t) => [...t, ...e.edges.filter((e) => !t.some((t) => t.id === e.id))]),
        setSelected(e.node.id),
        focusNode(e.node.id),
        announce(`${e.node.title || specOf(e.node).label} is back`));
    },
    openSettings = (e, t = false) => {
      (setSelected(e), setSettingsId(e), setPicker(null), (focusSettingsRef.current = t));
    },
    closeSettings = () => {
      let e = settingsId,
        t = !!settingsRef.current?.contains(document.activeElement);
      (setSettingsId(null), e && t && focusNode(e));
    };
  useEffect(() => {
    (settingsId &&
      focusSettingsRef.current &&
      settingsRef.current?.focus({
        preventScroll: true,
      }),
      (focusSettingsRef.current = false));
  }, [settingsId]);
  let run = runOpen ? runs[0] : undefined,
    step = run && run.at < run.steps.length ? run.steps[run.at] : undefined,
    runningId = step && run?.phase === "run" ? step.node : null,
    travelEdge = step && run?.phase === "travel" ? step.via : undefined,
    travelFrom = step?.via ? nodes.find((e) => e.id === edges.find((e) => e.id === step.via)?.from) : undefined,
    arrivalKind = travelFrom ? specOf(travelFrom).kind : undefined,
    travel =
      travelEdge && arrivalKind
        ? {
            edge: travelEdge,
            kind: arrivalKind,
          }
        : undefined,
    tookNow = new Map(run ? run.steps.slice(0, run.at).map((e) => [e.node, e.ms]) : []),
    failedNow = new Set(run ? run.steps.slice(0, run.at).flatMap((e) => (e.error ? [e.node] : [])) : []),
    runStatus = (() => {
      let e = runs[0];
      if (!e || !runOpen) return "";
      if (!e.steps.length) return "Nothing to run – no trigger is set up";
      let t = e.steps[e.at - 1];
      if (e.at >= e.steps.length) {
        let n = e.steps.reduce((e, t) => e + t.ms, 0);
        return t?.error
          ? `Test run failed at ${t.title}: ${t.error}`
          : `Test run finished: ${plural(e.steps.length, "step", "steps")} in ${formatMs(n)}`;
      }
      return t ? `${t.title} done in ${formatMs(t.ms)}. Running ${e.steps[e.at].title}` : `Running ${e.steps[0].title}`;
    })(),
    litEdges = new Set(
      run ? run.steps.slice(1, run.at + +(run.phase === "run")).flatMap((e) => (e.via ? [e.via] : [])) : [],
    ),
    tookLast = new Map(!run && runs[0] ? runs[0].steps.slice(0, runs[0].at).map((e) => [e.node, e.ms]) : []),
    startRun = () => {
      if (loading) return;
      let e = planRun(nodes, edges, stepResults),
        t = new Date();
      (setRuns((n) =>
        [
          {
            id: (n[0]?.id ?? 0) + 1,
            at: 0,
            phase: "run",
            steps: e,
            started: t.toLocaleTimeString("en-GB", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }),
          },
          ...n,
        ].slice(0, 5),
      ),
        setRunOpen(true),
        setRunTab("Runs"));
    };
  (useEffect(() => {
    let e = runs[0];
    if (!e || e.at >= e.steps.length || loading) return;
    let t = reducedMotion(),
      n = e.phase === "travel" ? TRAVEL_MS : t ? 600 : STEP_MS,
      r = window.setTimeout(
        () =>
          setRuns((n) => {
            let r = n[0];
            return r?.id === e.id
              ? [
                  r.phase === "travel"
                    ? {
                        ...r,
                        phase: "run",
                      }
                    : {
                        ...r,
                        at: r.at + 1,
                        phase: !t && r.steps[r.at + 1]?.via ? "travel" : "run",
                      },
                  ...n.slice(1),
                ]
              : n;
          }),
        n,
      );
    return () => window.clearTimeout(r);
  }, [runs, loading]),
    useEffect(() => {
      loading &&
        ((gestureRef.current = null),
        setWire(null),
        setPicker(null),
        setSettingsId(null),
        setRunOpen(false),
        setSelected(null),
        setSelectedEdge(null));
    }, [loading]));
  let [following, setFollowing] = useState(false);
  useEffect(() => {
    if (!runningId) return;
    let e = nodes.find((e) => e.id === runningId),
      t = viewportRef.current?.offsetHeight ?? size.h;
    if (!e) return;
    let n = viewRef.current,
      r = (e.y - HEAD_H) * n.k + n.y,
      i = (e.y + NODE_H) * n.k + n.y,
      a = i > t - 80 ? t - 80 - i : r < 60 ? 60 - r : 0;
    if (!a) return;
    (setFollowing(true),
      setView({
        ...n,
        y: n.y + a,
      }));
    let o = window.setTimeout(() => setFollowing(false), 700);
    return () => window.clearTimeout(o);
  }, [runningId]);
  let closeRun = () => {
      let e = !!rootRef.current?.querySelector(".ui-wf-run")?.contains(document.activeElement);
      (setRunOpen(false),
        e &&
          requestAnimationFrame(() =>
            rootRef.current?.querySelector(".ui-wf-tb__run")?.focus({
              preventScroll: true,
            }),
          ));
    },
    unsetNodes = nodes.filter((e) => !isSetUp(e));
  useEffect(() => {
    let e = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector(".ui-as-cmd")) return;
      let t = document.activeElement;
      if (wire) ((gestureRef.current = null), setWire(null));
      else if (picker) {
        let e = picker;
        (setPicker(null),
          requestAnimationFrame(() =>
            rootRef.current?.querySelector(`[data-add="${e.from}:${e.port}"]`)?.focus({
              preventScroll: true,
            }),
          ));
      } else if (settingsId) closeSettings();
      else if (paletteOpen && (narrow || rootRef.current?.querySelector(".ui-wf-pal")?.contains(t)))
        (setPaletteOpen(false),
          setTip(null),
          requestAnimationFrame(() =>
            rootRef.current?.querySelector(".ui-wf-tb__add")?.focus({
              preventScroll: true,
            }),
          ));
      else if (runOpen && rootRef.current?.querySelector(".ui-wf-run")?.contains(t)) closeRun();
      else if (tool !== "select") setTool("select");
      else if (selectedEdge) setSelectedEdge(null);
      else if (selected) setSelected(null);
      else return;
      e.preventDefault();
    };
    return (document.addEventListener("keydown", e), () => document.removeEventListener("keydown", e));
  });
  let onKeyDown = (e) => {
      if (isTypingTarget(e.target) || e.altKey) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && undoRef.current.length)
        return (e.preventDefault(), undo());
      if (e.metaKey || e.ctrlKey) return;
      let t = e.key;
      if ((t === "Delete" || t === "Backspace") && selectedEdge) return (e.preventDefault(), disconnect(selectedEdge));
      if (t === "v" || t === "V") setTool("select");
      else if (t === "c" || t === "C") setTool("comment");
      else if (t === "+" || t === "=") zoomBy(1.2);
      else if (t === "-") zoomBy(1 / 1.2);
      else if (t === "!" || (t === "1" && e.shiftKey)) fitView();
      else return;
      e.preventDefault();
    },
    onPointerDown = (e) => {
      wheelOwnedRef.current = true;
      let t = e.target;
      if (t.closest("button, input, textarea, .ui-wf-comment, .ui-wf-pin")) return;
      let n = toLocal(e.clientX, e.clientY);
      if (
        (pointersRef.current.set(e.pointerId, n),
        e.currentTarget.setPointerCapture(e.pointerId),
        pointersRef.current.size === 2)
      ) {
        let [e, t] = [...pointersRef.current.values()];
        gestureRef.current = {
          type: "pinch",
          d: Math.hypot(e.x - t.x, e.y - t.y) || 1,
          mx: (e.x + t.x) / 2,
          my: (e.y + t.y) / 2,
          view: viewRef.current,
        };
        return;
      }
      if (e.button !== 0 && e.button !== 1) return;
      let r = t.closest("[data-out]")?.dataset.out;
      if (r && e.button === 0 && !spaceHeld) {
        let [e, t] = r.split(":"),
          i = toWorld(n);
        ((gestureRef.current = {
          type: "wire",
          from: e,
          port: t,
        }),
          setWire({
            from: e,
            port: t,
            x: i.x,
            y: i.y,
            to: null,
          }),
          setSelectedEdge(null));
        return;
      }
      let i = t.closest("[data-edge]")?.dataset.edge;
      if (i && e.button === 0 && !spaceHeld && tool === "select") {
        (setSelectedEdge(i),
          setSelected(null),
          setSettingsId(null),
          viewportRef.current?.focus({
            preventScroll: true,
          }));
        return;
      }
      let a = t.closest("[data-node]"),
        o = a && nodes.find((e) => e.id === a.dataset.node);
      if (o && tool === "select" && !spaceHeld && e.button === 0) {
        (setSelectedEdge(null),
          (gestureRef.current = {
            type: "node",
            id: o.id,
            sx: e.clientX,
            sy: e.clientY,
            ox: o.x,
            oy: o.y,
            moved: false,
          }));
        return;
      }
      if (tool === "comment" && !o && e.button === 0 && !loading) {
        let e = toWorld(n),
          t = `c${Date.now()}`;
        (setComments((n) => [
          ...n.map((e) => ({
            ...e,
            open: false,
          })),
          {
            id: t,
            x: snap(e.x),
            y: snap(e.y),
            text: "",
            open: true,
          },
        ]),
          setTool("select"));
        return;
      }
      gestureRef.current = {
        type: "pan",
        sx: e.clientX,
        sy: e.clientY,
        view: viewRef.current,
        moved: false,
        background: !o,
      };
    },
    onPointerMove = (e) => {
      pointersRef.current.has(e.pointerId) && pointersRef.current.set(e.pointerId, toLocal(e.clientX, e.clientY));
      let t = gestureRef.current;
      if (!t) return;
      if (t.type === "pinch") {
        let [e, n] = [...pointersRef.current.values()];
        if (!e || !n) return;
        let r = clamp((t.view.k * Math.hypot(e.x - n.x, e.y - n.y)) / t.d, 0.2, 2),
          i = (e.x + n.x) / 2,
          a = (e.y + n.y) / 2;
        setView({
          k: r,
          x: i - (t.mx - t.view.x) * (r / t.view.k),
          y: a - (t.my - t.view.y) * (r / t.view.k),
        });
        return;
      }
      if (t.type === "wire") {
        let n = toWorld(toLocal(e.clientX, e.clientY));
        setWire(
          (e) =>
            e && {
              ...e,
              x: n.x,
              y: n.y,
              to: snapTarget(t.from, t.port, n),
            },
        );
        return;
      }
      let n = screenScale(),
        r = (e.clientX - t.sx) / n,
        i = (e.clientY - t.sy) / n;
      if (!(!t.moved && Math.hypot(r, i) < 3)) {
        if (((t.moved = true), t.type === "pan"))
          (setPanning(true),
            setView({
              ...t.view,
              x: t.view.x + r,
              y: t.view.y + i,
            }));
        else {
          let e = viewRef.current.k;
          patchNode(t.id, {
            x: snap(t.ox + r / e),
            y: snap(t.oy + i / e),
          });
        }
      }
    },
    onPointerUp = (e) => {
      pointersRef.current.delete(e.pointerId);
      let t = gestureRef.current;
      if (t?.type === "pinch") {
        let e = [...pointersRef.current.entries()][0];
        ((gestureRef.current = null), e && pointersRef.current.delete(e[0]));
        return;
      }
      if (((gestureRef.current = null), setPanning(false), t?.type === "wire")) {
        (wire?.to && e.type !== "pointercancel" && connect(t.from, t.port, wire.to), setWire(null));
        return;
      }
      t &&
        !t.moved &&
        e.type !== "pointercancel" &&
        (t.type === "node"
          ? openSettings(t.id)
          : t.background && (setSelected(null), setSelectedEdge(null), setSettingsId(null), setPicker(null)));
    },
    canConnect = (e, t, n) =>
      n.id !== e && canReceive(n) && !edges.some((r) => r.from === e && r.port === t && r.to === n.id),
    snapTarget = (e, t, n) => {
      let r = viewRef.current.k,
        i = null;
      for (let a of nodes) {
        if (!canConnect(e, t, a)) continue;
        let o = n.x >= a.x && n.x <= a.x + NODE_W && n.y >= a.y && n.y <= a.y + NODE_H,
          s = inPoint(a),
          c = o ? 0 : Math.hypot(s.x - n.x, s.y - n.y) * r;
        c < 28 &&
          (!i || c < i.d) &&
          (i = {
            id: a.id,
            d: c,
          });
      }
      return i?.id ?? null;
    },
    connect = (e, t, n) => {
      let r = nodes.find((e) => e.id === n);
      r &&
        canConnect(e, t, r) &&
        (setEdges((r) => [
          ...r,
          {
            id: `e${Date.now().toString(36)}`,
            from: e,
            port: t,
            to: n,
          },
        ]),
        announce(`Connected to ${r.title || specOf(r).label}`));
    },
    disconnect = (e) => {
      let t = edges.find((t) => t.id === e);
      if (!t) return;
      (setEdges((t) => t.filter((t) => t.id !== e)), selectedEdge === e && setSelectedEdge(null));
      let n = nodes.find((e) => e.id === t.to);
      announce(`Connection to ${n?.title || "node"} removed`);
    },
    paletteDragRef = useRef(null),
    justDroppedRef = useRef(false),
    paletteDragHandlers = useRef({
      move: () => {},
      up: () => {},
    }),
    startPaletteDrag = (e, t) => {
      t.button === 0 &&
        (paletteDragRef.current = {
          type: e,
          sx: t.clientX,
          sy: t.clientY,
          id: t.pointerId,
          started: false,
        });
    };
  ((paletteDragHandlers.current.move = (e) => {
    let t = paletteDragRef.current;
    if (
      !t ||
      e.pointerId !== t.id ||
      !areaRef.current ||
      !viewportRef.current ||
      (!t.started && Math.hypot(e.clientX - t.sx, e.clientY - t.sy) < 5)
    )
      return;
    t.started || ((t.started = true), setTip(null), narrow && setPaletteOpen(false));
    let n = areaRef.current.getBoundingClientRect(),
      r = n.width / areaRef.current.offsetWidth || 1,
      i = viewportRef.current.getBoundingClientRect(),
      a = narrow ? null : rootRef.current?.querySelector(".ui-wf-pal")?.getBoundingClientRect(),
      o = e.clientX >= i.left && e.clientX <= i.right && e.clientY >= i.top && e.clientY <= i.bottom,
      s = !!a && e.clientX >= a.left && e.clientX <= a.right && e.clientY >= a.top && e.clientY <= a.bottom;
    setDragItem({
      type: t.type,
      x: (e.clientX - n.left) / r,
      y: (e.clientY - n.top) / r,
      over: o && !s,
    });
  }),
    (paletteDragHandlers.current.up = (e) => {
      let t = paletteDragRef.current;
      if (
        !t ||
        e.pointerId !== t.id ||
        ((paletteDragRef.current = null), !t.started) ||
        ((justDroppedRef.current = true),
        window.setTimeout(() => (justDroppedRef.current = false)),
        setDragItem(null),
        e.type === "pointercancel" || !dragItem?.over)
      )
        return;
      let n = toWorld(toLocal(e.clientX, e.clientY));
      addNode(t.type, {
        at: {
          x: n.x - NODE_W / 2,
          y: n.y - NODE_H / 2,
        },
      });
    }),
    useEffect(() => {
      let e = (e) => paletteDragHandlers.current.move(e),
        t = (e) => paletteDragHandlers.current.up(e);
      return (
        window.addEventListener("pointermove", e),
        window.addEventListener("pointerup", t),
        window.addEventListener("pointercancel", t),
        () => {
          (window.removeEventListener("pointermove", e),
            window.removeEventListener("pointerup", t),
            window.removeEventListener("pointercancel", t));
        }
      );
    }, []));
  let revealNode = (e) => {
      let t = viewRef.current,
        n = e.x * t.k + t.x,
        r = e.y * t.k + t.y,
        i = !narrow && paletteOpen ? 240 : 24,
        a = size.w - (!narrow && settingsId ? 344 : 24),
        o = t.x,
        s = t.y;
      (n < i ? (o += i - n) : n + NODE_W * t.k > a && (o -= n + NODE_W * t.k - a),
        r < 64 ? (s += 64 - r) : r + NODE_H * t.k > size.h - 72 && (s -= r + NODE_H * t.k - (size.h - 72)),
        (o !== t.x || s !== t.y) &&
          setView({
            ...t,
            x: o,
            y: s,
          }));
    },
    readingOrder = [...nodes].sort((e, t) => e.y - t.y || e.x - t.x),
    tabStopId = nodes.some((e) => e.id === selected) ? selected : readingOrder[0]?.id,
    moveFocus = (e) => {
      e && (setSelected(e), setSelectedEdge(null), focusNode(e));
    },
    neighbour = (e, t) => {
      let n = readingOrder.indexOf(e);
      if (t === "Home") return readingOrder[0]?.id;
      if (t === "End") return readingOrder[readingOrder.length - 1]?.id;
      if (t === "ArrowDown")
        return (
          portsOf(e).flatMap((t) => edges.filter((n) => n.from === e.id && n.port === t.id).map((e) => e.to))[0] ??
          readingOrder[n + 1]?.id
        );
      if (t === "ArrowUp") return edges.find((t) => t.to === e.id)?.from ?? readingOrder[n - 1]?.id;
      let r = t === "ArrowLeft",
        i = nodes.filter((t) => t.id !== e.id && Math.abs(t.y - e.y) < NODE_H && (r ? t.x < e.x : t.x > e.x));
      return (
        i.sort((t, n) => Math.abs(t.x - e.x) - Math.abs(n.x - e.x)),
        i[0]?.id ?? readingOrder[n + (r ? -1 : 1)]?.id
      );
    },
    edgesOf = (e) => [...edges.filter((t) => t.from === e), ...edges.filter((t) => t.to === e)],
    focusEdge = (e) =>
      requestAnimationFrame(() =>
        rootRef.current?.querySelector(`[data-edge="${e}"]`)?.focus({
          preventScroll: true,
        }),
      ),
    edgeHomeRef = useRef(null),
    onNodeKeyDown = (e, t) => {
      if (e.target !== e.currentTarget) return;
      let n = e.key;
      if (n === "Enter" || n === " ") (e.preventDefault(), openSettings(t.id, true));
      else if (n === "Delete" || n === "Backspace") (e.preventDefault(), removeNode(t.id));
      else if (n.startsWith("Arrow") && e.altKey) {
        e.preventDefault();
        let r = e.shiftKey ? 50 : 10,
          i = n === "ArrowLeft" ? -r : n === "ArrowRight" ? r : 0,
          a = n === "ArrowUp" ? -r : n === "ArrowDown" ? r : 0;
        (setSelected(t.id),
          patchNode(t.id, {
            x: t.x + i,
            y: t.y + a,
          }));
      } else if (n.startsWith("Arrow") || n === "Home" || n === "End") (e.preventDefault(), moveFocus(neighbour(t, n)));
      else if (n === "e" || n === "E") {
        let n = edgesOf(t.id)[0];
        if (!n) return announce("No connections yet – drag from an output, or use Connect to… in its settings");
        (e.preventDefault(), e.stopPropagation(), (edgeHomeRef.current = t.id), focusEdge(n.id));
      } else if (n === "a" || n === "A") {
        let n = freePortOf(t),
          r = n && rootRef.current?.querySelector(`[data-add="${t.id}:${n.id}"]`);
        if (!r || !n) return;
        (e.preventDefault(), e.stopPropagation(), openAddMenu(t, n.id, r));
      }
    },
    onEdgeKeyDown = (e, t) => {
      let n = edgeHomeRef.current && nodes.some((e) => e.id === edgeHomeRef.current) ? edgeHomeRef.current : t.from,
        r = e.key;
      if (r === "Delete" || r === "Backspace") (disconnect(t.id), moveFocus(n));
      else if (r === "Escape" || r === "ArrowUp") moveFocus(r === "Escape" ? n : t.from);
      else if (r === "ArrowDown") moveFocus(t.to);
      else if (r === "ArrowLeft" || r === "ArrowRight" || r === "e" || r === "E") {
        let e = edgesOf(n),
          i = e[(e.findIndex((e) => e.id === t.id) + (r === "ArrowLeft" ? -1 : 1) + e.length) % e.length];
        i && focusEdge(i.id);
      } else return;
      (e.preventDefault(), e.stopPropagation());
    },
    showTip = (e, t) => {
      if (!e || !t || narrow || !areaRef.current) return setTip(null);
      let n = t.getBoundingClientRect(),
        r = areaRef.current.getBoundingClientRect(),
        i = r.width / areaRef.current.offsetWidth || 1;
      setTip({
        type: e.type,
        text: e.description,
        x: (n.right - r.left) / i + 10,
        y: (n.top - r.top + n.height / 2) / i,
      });
    },
    openAddMenu = (e, t, n) => {
      if (!areaRef.current) return;
      let r = n.getBoundingClientRect(),
        i = areaRef.current.getBoundingClientRect(),
        a = i.width / areaRef.current.offsetWidth || 1,
        o = areaRef.current.offsetWidth,
        s = areaRef.current.offsetHeight,
        c = clamp((r.left + r.width / 2 - i.left) / a - 120, 8, o - 248),
        l = (r.bottom - i.top) / a + 8,
        u = l + 340 > s - 8 ? clamp((r.top - i.top) / a - 348, 8, Math.max(8, s - 340)) : l;
      (setSelected(e.id),
        setPicker({
          from: e.id,
          port: t,
          x: c,
          y: u,
        }));
    },
    wireFrom = wire && nodes.find((e) => e.id === wire.from),
    wirePort = wireFrom && portsOf(wireFrom).find((e) => e.id === wire.port),
    wireStart = wireFrom && wirePort ? outPoint(wireFrom, wirePort) : null,
    wireTarget = wire?.to ? nodes.find((e) => e.id === wire.to) : undefined,
    settingsNode = nodes.find((e) => e.id === settingsId),
    showScrim = narrow && (paletteOpen || !!settingsNode);
  return (
    <AppShell
      active="Workflows"
      nav={workflowNav}
      groups={workflowGroups}
      workspace={workspace}
      workspaceMeta="Team · 12 members"
      sideCards={false}
      {...shellProps}
    >
      <div
        ref={rootRef}
        className="ui-wf"
        data-narrow={narrow || undefined}
        data-resizing={runResizing || undefined}
        style={{
          "--run-h": `${runHeight}px`,
          "--run-space": `${runOpen ? runHeight : 0}px`,
        }}
        onKeyDown={onKeyDown}
      >
        <div
          ref={areaRef}
          className="ui-wf__area"
          data-settings={(settingsNode && !narrow) || undefined}
          data-palette={(paletteOpen && !narrow) || undefined}
        >
          <div className="ui-wf-top">
            <Crumbs org={workspace} project={project} branch={branch} onPick={announce} />
            <button
              type="button"
              className="ui-wf-btn ui-wf-btn--primary ui-wf-publish"
              aria-label={labels.publish ?? "Publish"}
              title={labels.publish ?? "Publish"}
              onClick={() => announce("Published to Production")}
            >
              <Icon icon={Rocket01Icon} size={14} />
              <span>{labels.publish ?? "Publish"}</span>
            </button>
          </div>
          {paletteOpen && (
            <Palette
              groups={palette}
              sheet={narrow}
              tip={tip?.type}
              onPick={pickFromPalette}
              onDragStart={startPaletteDrag}
              onTip={showTip}
              onClose={() => {
                (setPaletteOpen(false), setTip(null));
              }}
            />
          )}
          <div
            ref={viewportRef}
            className="ui-wf-vp"
            tabIndex={-1}
            role="group"
            aria-label="Workflow canvas"
            aria-roledescription="canvas"
            data-tool={spaceHeld ? "hand" : tool}
            data-panning={panning || undefined}
            data-wiring={wire ? "" : undefined}
            data-follow={following || undefined}
            style={{
              backgroundSize: `${gridStep(view.k)}px ${gridStep(view.k)}px`,
              backgroundPosition: `${view.x}px ${view.y}px`,
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onScroll={(e) => {
              ((e.currentTarget.scrollLeft = 0), (e.currentTarget.scrollTop = 0));
            }}
          >
            <div
              className="ui-wf-world"
              style={{
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
              }}
            >
              {loading ? (
                <CanvasSkeleton nodes={nodes} edges={edges} />
              ) : (
                <>
                  <Edges
                    nodes={nodes}
                    edges={edges}
                    lit={litEdges}
                    selected={selectedEdge}
                    travel={travel}
                    onEdgeKey={onEdgeKeyDown}
                    onEdgeFocus={(e) => {
                      (setSelectedEdge(e.id), setSelected(null));
                    }}
                    draft={
                      wire && wireStart
                        ? {
                            x1: wireStart.x,
                            y1: wireStart.y,
                            ...(wireTarget
                              ? {
                                  x2: inPoint(wireTarget).x,
                                  y2: inPoint(wireTarget).y,
                                }
                              : {
                                  x2: wire.x,
                                  y2: wire.y,
                                }),
                            snapped: !!wireTarget,
                          }
                        : null
                    }
                  />
                  <EdgeTags nodes={nodes} edges={edges} />
                  {nodes.map((e) => (
                    <WorkflowNode
                      key={e.id}
                      node={e}
                      selected={selected === e.id}
                      detail={nodeDetail(e, nodes, edges)}
                      run={
                        runningId === e.id
                          ? "running"
                          : failedNow.has(e.id)
                            ? "failed"
                            : tookNow.has(e.id)
                              ? "done"
                              : undefined
                      }
                      took={tookNow.get(e.id) ?? tookLast.get(e.id)}
                      last={!tookNow.has(e.id) && tookLast.has(e.id)}
                      arrival={runningId === e.id ? arrivalKind : undefined}
                      freePorts={portsOf(e)
                        .filter((t) => !edges.some((n) => n.from === e.id && n.port === t.id))
                        .map((e) => e.id)}
                      pickerOpen={picker?.from === e.id ? picker.port : undefined}
                      wire={
                        wire
                          ? wire.to === e.id
                            ? "snap"
                            : canConnect(wire.from, wire.port, e)
                              ? "valid"
                              : undefined
                          : undefined
                      }
                      tabStop={tabStopId === e.id}
                      onAdd={(t, n) => openAddMenu(e, t, n)}
                      onKeyDown={(t) => onNodeKeyDown(t, e)}
                      onFocus={(t) => {
                        (setSelected(e.id), setSelectedEdge(null), t && revealNode(e));
                      }}
                    />
                  ))}
                  {comments.map((e) => (
                    <CommentPin
                      key={e.id}
                      comment={e}
                      author={e.author ?? shellProps.user?.name ?? "Alex Morgan"}
                      scale={() => view.k * screenScale()}
                      onChange={(t) =>
                        setComments((n) =>
                          n.map((n) =>
                            n.id === e.id
                              ? {
                                  ...n,
                                  ...t,
                                }
                              : t.open
                                ? {
                                    ...n,
                                    open: false,
                                  }
                                : n,
                          ),
                        )
                      }
                      onDelete={() => {
                        (setComments((t) => t.filter((t) => t.id !== e.id)),
                          e.text.trim() && announce("Comment deleted"),
                          viewportRef.current?.focus({
                            preventScroll: true,
                          }));
                      }}
                      onResolve={() => {
                        (setComments((t) => t.filter((t) => t.id !== e.id)),
                          announce("Comment resolved"),
                          viewportRef.current?.focus({
                            preventScroll: true,
                          }));
                      }}
                    />
                  ))}
                </>
              )}
            </div>
            {!loading && nodes.length === 0 && (
              <div className="ui-wf-empty">
                <EmptyState
                  bare
                  icon={FlashIcon}
                  title="Add a trigger"
                  text="Every workflow starts with a trigger – drag one in from the palette, or add it here."
                  action={
                    <button
                      type="button"
                      className="ui-wf-btn"
                      onClick={() => (narrow || !paletteOpen ? setPaletteOpen(true) : addNode("signup"))}
                    >
                      <Icon icon={PlusSignIcon} size={14} />
                      Add trigger
                    </button>
                  }
                />
              </div>
            )}
          </div>
          {tip && !narrow && paletteOpen && (
            <span
              id="ui-wf-tip"
              role="tooltip"
              className="ui-wf-tip"
              style={{
                left: tip.x,
                top: tip.y,
              }}
            >
              {tip.text}
            </span>
          )}
          {picker && (
            <AddMenu
              groups={palette}
              x={narrow ? 8 : picker.x}
              y={narrow ? 8 : picker.y}
              onPick={(e) => {
                let t = picker;
                (setPicker(null),
                  addNode(e, {
                    from: {
                      node: t.from,
                      port: t.port,
                    },
                  }));
              }}
              onClose={() => setPicker(null)}
            />
          )}
          <Toolbar
            tool={tool}
            zoom={view.k}
            paletteOpen={paletteOpen}
            running={!!runningId}
            disabled={loading}
            onTool={setTool}
            onPalette={() => {
              (setPaletteOpen((e) => !e), setTip(null));
            }}
            onFit={() => fitView()}
            onZoom={zoomBy}
            onZoomReset={() =>
              zoomAt(
                {
                  x: size.w / 2,
                  y: size.h / 2,
                },
                1 / view.k,
              )
            }
            onRun={startRun}
          />
          {dragItem && (
            <div
              className="ui-wf-ghost"
              data-over={dragItem.over || undefined}
              style={{
                left: dragItem.x,
                top: dragItem.y,
                transform: `scale(${view.k})`,
              }}
              inert
              aria-hidden="true"
            >
              {(() => {
                let e = paletteItems.find((e) => e.type === dragItem.type);
                return e ? (
                  <WorkflowNode
                    preview
                    node={{
                      id: "ghost",
                      type: e.type,
                      title: e.label,
                      x: -136,
                      y: -55,
                      config: defaultConfig(e),
                    }}
                    freePorts={[]}
                  />
                ) : null;
              })()}
            </div>
          )}
          {toast}
        </div>
        <RunPanel
          open={runOpen}
          height={runHeight}
          maxHeight={Math.max(180, size.root - 200)}
          tab={runTab}
          runs={runs}
          nodes={nodes}
          errors={unsetNodes}
          announce={runStatus}
          onTab={setRunTab}
          onResize={setRunHeight}
          onResizing={setRunResizing}
          onClose={closeRun}
          onRun={startRun}
          onPick={(e) => {
            setSelected(e);
            let t = nodes.find((t) => t.id === e);
            t && revealNode(t);
          }}
          onOpenSettings={(e) => openSettings(e, true)}
        />
        {showScrim && (
          <div
            className="ui-wf-scrim"
            aria-hidden="true"
            onClick={() => (settingsNode ? setSettingsId(null) : setPaletteOpen(false))}
          />
        )}
        {settingsNode && (
          <NodeSettings
            key={settingsNode.id}
            panelRef={settingsRef}
            node={settingsNode}
            sheet={narrow}
            nodes={nodes}
            edges={edges}
            onConnect={(e, t) => connect(settingsNode.id, e, t)}
            onDisconnect={disconnect}
            onChange={(e) => patchNode(settingsNode.id, e)}
            onConfig={(e) => patchConfig(settingsNode.id, e)}
            onRemove={() => removeNode(settingsNode.id)}
            onClose={closeSettings}
          />
        )}
      </div>
    </AppShell>
  );
}
function Crumbs({ org: e, project: t, branch: n, onPick: r }) {
  let [i, a] = useState(n),
    [c, l] = useState(t),
    u =
      (e, t, n) =>
      ({ open: r, toggle: i }) => (
        <button type="button" className="ui-wf-crumb" aria-haspopup="menu" aria-expanded={r} title={t} onClick={i}>
          {e}
          {n}
          <Icon icon={ArrowDown01Icon} size={12} />
        </button>
      ),
    f = [
      {
        label: e,
        description: "Team · 12 members",
        logo: <span className="ui-wf-logo">{firstLetter(e) || "N"}</span>,
        checked: true,
      },
      {
        label: "Personal",
        description: "Free",
        icon: UserAdd01Icon,
        checked: false,
        onSelect: () => r("Switched to Personal"),
      },
      {
        label: "Organisation settings",
        icon: SettingsIcon,
        divider: true,
        onSelect: () => r("Open organisation settings here"),
      },
      {
        label: "Members",
        icon: UserMultiple02Icon,
        onSelect: () => r("Open members here"),
      },
      {
        label: "New organisation",
        icon: Building03Icon,
        divider: true,
        onSelect: () => r("Create an organisation here"),
      },
    ],
    p = [
      ...[t, "Invoice processing", "Support triage"].map((e) => ({
        label: e,
        icon: DashboardSquare02Icon,
        checked: e === c,
        onSelect: () => l(e),
      })),
      {
        label: "New project",
        icon: PlusSignIcon,
        divider: true,
        onSelect: () => r("Create a project here"),
      },
      {
        label: "Project settings",
        icon: SettingsIcon,
        onSelect: () => r("Open project settings here"),
      },
    ],
    m = [
      ...(n === "Main"
        ? []
        : [
            {
              label: n,
              description: "Draft",
              icon: GitForkIcon,
              checked: i === n,
              onSelect: () => a(n),
            },
          ]),
      {
        label: "Main",
        description: "Production",
        icon: GitForkIcon,
        checked: i === "Main",
        onSelect: () => a("Main"),
      },
      {
        label: "Staging",
        description: "Preview",
        icon: GitForkIcon,
        checked: i === "Staging",
        onSelect: () => a("Staging"),
      },
      {
        label: "enrich-v2",
        description: "Draft · 2 changes",
        icon: GitForkIcon,
        checked: i === "enrich-v2",
        onSelect: () => a("enrich-v2"),
      },
      {
        label: "New branch",
        icon: PlusSignIcon,
        divider: true,
        onSelect: () => r("Branch created from Main"),
      },
      {
        label: "Compare changes",
        icon: GitCompareIcon,
        onSelect: () => r("Open the diff here"),
      },
    ];
  return (
    <nav className="ui-wf-path" aria-label="Workflow path">
      <ShellMenu
        className="ui-wf-path__org"
        items={f}
        trigger={u(
          <>
            <span className="ui-wf-logo" aria-hidden="true">
              {firstLetter(e) || "N"}
            </span>
            <span className="ui-wf-crumb__text" dir="auto">
              {e}
            </span>
          </>,
          e,
          <span className="ui-wf-plan">Team</span>,
        )}
      />
      <i aria-hidden="true">/</i>
      <ShellMenu
        items={p}
        trigger={u(
          <span className="ui-wf-crumb__text" dir="auto">
            {c}
          </span>,
          c,
        )}
      />
      <i aria-hidden="true">/</i>
      <ShellMenu
        items={m}
        trigger={u(
          <span className="ui-wf-crumb__text" dir="auto">
            {i}
          </span>,
          i,
          <span className="ui-wf-env">{i === "Main" ? "Production" : i === "Staging" ? "Preview" : "Draft"}</span>,
        )}
      />
    </nav>
  );
}
function PaletteList({
  groups: e,
  tip: t,
  onPick: n,
  onDragStart: r,
  onTip: i,
  filter: a = "",
  skipTriggers: o,
  roving: s,
}) {
  let c = a.trim().toLowerCase(),
    l = e
      .filter((e) => !(o && e.id === "triggers"))
      .map((e) => ({
        ...e,
        items: e.items.filter(
          (e) => !c || e.label.toLowerCase().includes(c) || e.description.toLowerCase().includes(c),
        ),
      }))
      .filter((e) => e.items.length),
    [u, d] = useState(null),
    f = l.flatMap((e) => e.items.map((e) => e.type)),
    p = u && f.includes(u) ? u : f[0];
  return l.length ? (
    <div
      className="ui-wf-pal__groups"
      onKeyDown={(e) => {
        if (!s || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
        let t = [...e.currentTarget.querySelectorAll(".ui-wf-pal__item")],
          n = t.indexOf(document.activeElement),
          r =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? t.length - 1
                : clamp(n + (e.key === "ArrowDown" ? 1 : -1), 0, t.length - 1);
        (e.preventDefault(), t[r]?.focus());
      }}
    >
      {l.map((e) => (
        <section key={e.id} className="ui-wf-pal__group" aria-label={e.label}>
          <h3 className="ui-wf-pal__head">
            {e.label}
            <span>{e.items.length}</span>
          </h3>
          {e.items.map((e) => (
            <button
              key={e.type}
              type="button"
              className="ui-wf-pal__item"
              data-drag={r ? "" : undefined}
              tabIndex={s ? (p === e.type ? 0 : -1) : undefined}
              aria-describedby={t === e.type ? "ui-wf-tip" : undefined}
              onClick={() => n(e.type)}
              onPointerEnter={(t) => i?.(e, t.currentTarget)}
              onPointerLeave={() => i?.(null)}
              onFocus={(t) => {
                (d(e.type), t.currentTarget.matches(":focus-visible") && i?.(e, t.currentTarget));
              }}
              onBlur={() => i?.(null)}
              onPointerDown={(t) => r?.(e.type, t)}
            >
              <span className="ui-wf-pal__icon">
                <Icon icon={e.icon} size={15} />
              </span>
              <span className="ui-wf-pal__text">
                <span className="ui-wf-pal__label">{e.label}</span>
                <span className="ui-wf-pal__desc">{e.description}</span>
              </span>
            </button>
          ))}
        </section>
      ))}
    </div>
  ) : (
    <p className="ui-wf-pal__none">No nodes match “{a.trim()}”</p>
  );
}
function Palette({ groups: e, sheet: t, tip: n, onPick: r, onDragStart: i, onTip: a, onClose: o }) {
  let s = useRef(null);
  return (
    useEffect(() => {
      t &&
        s.current?.querySelector(".ui-wf-pal__item")?.focus({
          preventScroll: true,
        });
    }, [t]),
    (
      <aside
        ref={s}
        className="ui-wf-pal"
        aria-label="Add nodes"
        role={t ? "dialog" : undefined}
        aria-modal={t || undefined}
        data-sheet={t || undefined}
        onKeyDown={t ? trapTab : undefined}
      >
        <header className="ui-wf-pal__top">
          <span>{t ? "Add node" : "Nodes"}</span>
          <button type="button" className="ui-as-icon-btn" aria-label="Close nodes" onClick={o}>
            <Icon icon={CancelIcon} size={14} />
          </button>
        </header>
        <div className="ui-wf-pal__scroll" onScroll={() => a(null)}>
          <PaletteList groups={e} tip={n} onPick={r} onDragStart={i} onTip={a} roving />
        </div>
      </aside>
    )
  );
}
function AddMenu({ groups: e, x: t, y: n, onPick: r, onClose: i }) {
  let [a, o] = useState(""),
    s = useRef(null);
  useEffect(() => {
    let e = (e) => {
      let t = e.target;
      !s.current?.contains(t) && !t.closest("[data-add]") && i();
    };
    return (document.addEventListener("pointerdown", e), () => document.removeEventListener("pointerdown", e));
  }, [i]);
  let c = e
    .filter((e) => e.id !== "triggers")
    .flatMap((e) => e.items)
    .find((e) => !a.trim() || e.label.toLowerCase().includes(a.trim().toLowerCase()));
  return (
    <div
      ref={s}
      className="ui-wf-picker"
      role="dialog"
      aria-label="Add a node here"
      style={{
        left: t,
        top: n,
      }}
      onBlur={(e) => {
        let t = e.relatedTarget;
        t && !e.currentTarget.contains(t) && i();
      }}
    >
      <label className="ui-wf-picker__search">
        <Icon icon={Search01Icon} size={14} />
        <input
          autoFocus
          value={a}
          placeholder="Search nodes…"
          aria-label="Search nodes"
          onChange={(e) => o(e.target.value)}
          onKeyDown={(e) => {
            (e.key === "Enter" && c && (e.preventDefault(), r(c.type)),
              e.key === "ArrowDown" && (e.preventDefault(), s.current?.querySelector(".ui-wf-pal__item")?.focus()));
          }}
        />
      </label>
      <div
        className="ui-wf-picker__list"
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          let t = [...(s.current?.querySelectorAll(".ui-wf-pal__item") ?? [])],
            n = t.indexOf(document.activeElement);
          (e.preventDefault(),
            e.key === "ArrowUp" && n <= 0
              ? s.current?.querySelector("input")?.focus()
              : t[clamp(n + (e.key === "ArrowDown" ? 1 : -1), 0, t.length - 1)]?.focus());
        }}
      >
        <PaletteList groups={e} filter={a} skipTriggers onPick={r} />
      </div>
    </div>
  );
}
const NODE_OUTLINE = (() => {
  let e = NODE_W,
    t = NODE_H;
  return `M${e / 2},${t} H10 A10,10 0 0 1 0,100 V10 A10,10 0 0 1 10,0 H262 A10,10 0 0 1 ${e},10 V100 A10,10 0 0 1 262,${t} Z`;
})();
function WorkflowNode({
  node: e,
  detail: t,
  selected: n,
  run: r,
  took: i,
  last: o,
  arrival: s,
  freePorts: c,
  pickerOpen: l,
  wire: u,
  preview: d,
  tabStop: f,
  onAdd: p,
  onKeyDown: m,
  onFocus: h,
}) {
  let g = specOf(e),
    _ = isSetUp(e),
    y = e.title.trim() || g.label,
    b = g.kind === "trigger" && e.config?.active === false,
    x = t ?? nodeDetail(e, [], []),
    S =
      r === "running"
        ? {
            text: "Running",
            icon: <RunSpinner />,
          }
        : r === "failed"
          ? {
              text: "Failed",
              tone: "warn",
              icon: <Icon icon={CancelIcon} size={11} stroke={2.4} />,
            }
          : r === "done"
            ? {
                text: formatMs(i ?? 0),
                tone: "done",
                icon: <Icon icon={Tick02Icon} size={11} stroke={2.4} />,
              }
            : _
              ? b
                ? {
                    text: "Paused",
                  }
                : o && i !== undefined
                  ? {
                      text: `Last run ${formatMs(i)}`,
                    }
                  : g.kind === "agent"
                    ? {
                        text: plural(e.config?.tools?.length ?? 0, "tool", "tools"),
                      }
                    : g.type === "branch"
                      ? {
                          text: "2 paths",
                        }
                      : g.type === "http"
                        ? {
                            text: e.config?.method ?? "GET",
                          }
                        : {
                            text: "Ready",
                          }
              : {
                  text: "Not configured",
                  tone: "warn",
                };
  return (
    <div
      className="ui-wf-node"
      data-node={d ? undefined : e.id}
      data-kind={g.kind}
      data-selected={n || undefined}
      data-run={r}
      data-off={b || undefined}
      data-wire={u}
      data-arrived={s}
      style={{
        left: e.x,
        top: e.y,
      }}
      tabIndex={!d && f ? 0 : -1}
      role={d ? undefined : "button"}
      aria-hidden={d || undefined}
      aria-pressed={d ? undefined : !!n}
      aria-label={d ? undefined : `${y}, ${kindLabels[g.kind]}, ${S.text}`}
      aria-keyshortcuts={d ? undefined : "Enter Delete A E Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"}
      onKeyDown={m}
      onFocus={(e) => e.target === e.currentTarget && h?.(e.currentTarget.matches(":focus-visible"))}
    >
      <span className="ui-wf-node__kind" aria-hidden="true">
        {kindLabels[g.kind]}
      </span>
      {s && <span className="ui-wf-arrive" data-from={s} aria-hidden="true" />}
      {r === "running" && (
        <svg className="ui-wf-trace" viewBox={`0 0 ${NODE_W} ${NODE_H}`} aria-hidden="true">
          <g className="ui-wf-trace__glow">
            {[1, 2, 3].map((e) => (
              <path key={e} className={`ui-wf-trace__seg ui-wf-trace__seg--${e}`} d={NODE_OUTLINE} pathLength={1} />
            ))}
          </g>
          {[1, 2, 3].map((e) => (
            <path
              key={e}
              className={`ui-wf-trace__line ui-wf-trace__seg ui-wf-trace__seg--${e}`}
              d={NODE_OUTLINE}
              pathLength={1}
            />
          ))}
        </svg>
      )}
      <span className="ui-wf-node__head">
        <span className="ui-wf-node__tile" aria-hidden="true">
          <Icon icon={_ ? g.icon : Alert02Icon} size={14} />
        </span>
        <b title={y} dir="auto">
          {y}
        </b>
        <span className="ui-wf-node__chip" data-tone={S.tone}>
          {S.icon}
          {S.text}
        </span>
      </span>
      <span className="ui-wf-node__line" data-warn={x.warn || undefined} title={x.text} dir="auto">
        {x.text}
      </span>
      <span className="ui-wf-node__well">
        {x.files ? (
          <span className="ui-wf-node__files" title={x.files.join(", ")}>
            {x.files.slice(0, x.files.length > 3 ? 2 : 3).map((e) => (
              <FileChip key={e} name={e} />
            ))}
            {x.files.length > 3 && <span className="ui-wf-node__more">+{intFormat.format(x.files.length - 2)}</span>}
          </span>
        ) : x.chips ? (
          <span
            className="ui-wf-node__chips"
            title={x.chips.length > 3 ? `${x.chips[0]} · ${x.chips.slice(1).join(", ")}` : undefined}
          >
            {x.chips.slice(0, x.chips.length > 3 ? 2 : 3).map((e, t) => (
              <span
                key={`${t}-${e}`}
                className="ui-wf-node__tag"
                data-model={t === 0 || undefined}
                title={t === 0 ? `Model: ${e}` : e}
                dir="auto"
              >
                {t === 0 && <Icon icon={SparklesIcon} size={10} />}
                <span>{e}</span>
              </span>
            ))}
            {x.chips.length > 3 && <span className="ui-wf-node__more">+{intFormat.format(x.chips.length - 2)}</span>}
          </span>
        ) : (
          <code className="ui-wf-node__mono" title={x.mono}>
            {x.mono || "–"}
          </code>
        )}
      </span>
      {canReceive(e) && <span className="ui-wf-port ui-wf-port--in" aria-hidden="true" />}
      {portsOf(e).map((t) => (
        <span
          key={t.id}
          className="ui-wf-out"
          style={{
            left: t.dx,
          }}
        >
          <span
            className="ui-wf-port ui-wf-port--out"
            data-out={d ? undefined : `${e.id}:${t.id}`}
            title={d ? undefined : "Drag to connect"}
            aria-hidden="true"
          />
          {t.label && c.includes(t.id) && <span className="ui-wf-out__label">{t.label}</span>}
          {c.includes(t.id) && (
            <button
              type="button"
              className="ui-wf-add"
              data-add={`${e.id}:${t.id}`}
              data-tip="Add node"
              tabIndex={-1}
              aria-label={`Add node after ${y}${t.label ? ` (${t.label})` : ""}`}
              aria-expanded={l === t.id}
              aria-haspopup="dialog"
              onClick={(e) => p?.(t.id, e.currentTarget)}
            >
              <Icon icon={PlusSignIcon} size={10} stroke={2.4} />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}
const skelTitleW = [52, 52, 40, 30, 36, 44, 44],
  skelLineW = [84, 120, 116, 104, 52, 88, 96],
  skelChipW = [44, 96, 52, 36, 52, 44, 44],
  skelMonoW = [124, 160, 176, 196, 140, 112, 132],
  skelTextW = [96, 120, 148, 200, 128, 156, 112];
function CanvasSkeleton({ nodes: e, edges: t }) {
  let n = (e, t) => e[t % e.length];
  return (
    <Loading label="Loading workflow" className="ui-wf-skel-world">
      <svg className="ui-wf-edges" aria-hidden="true">
        {t.map((t) => {
          let n = edgeGeometry(e, t);
          return n ? <path key={t.id} className="ui-wf-edge" d={n.d} /> : null;
        })}
      </svg>
      {e.map((e, t) => (
        <div
          key={e.id}
          className="ui-wf-node"
          data-skel=""
          style={{
            left: e.x,
            top: e.y,
          }}
        >
          <span className="ui-wf-node__kind ui-wf-skel-kind">
            <Skeleton width={n(skelTitleW, t)} height={8} />
          </span>
          <span className="ui-wf-node__head">
            <Skeleton width={24} height={24} radius={7} />
            <span className="ui-wf-skel-title">
              <Skeleton width={n(skelLineW, t)} height={10} />
            </span>
            <Skeleton width={n(skelChipW, t)} height={20} radius={5} />
          </span>
          <span className="ui-wf-node__line ui-wf-skel-line">
            <Skeleton width={n(skelMonoW, t)} height={8} />
          </span>
          <span className="ui-wf-node__well">
            <Skeleton width={n(skelTextW, t)} height={8} />
          </span>
        </div>
      ))}
    </Loading>
  );
}
const edgeGeometry = (e, t) => {
  let n = e.find((e) => e.id === t.from),
    r = e.find((e) => e.id === t.to);
  if (!n || !r) return null;
  let i = portsOf(n).find((e) => e.id === t.port) ?? portsOf(n)[0];
  if (!i) return null;
  let a = outPoint(n, i),
    o = inPoint(r);
  return {
    o: a,
    i: o,
    d: edgePath(a.x, a.y, o.x, o.y),
    label: i.label,
    from: n,
  };
};
function Edges({ nodes: e, edges: t, lit: n, selected: r, travel: i, draft: a, onEdgeKey: o, onEdgeFocus: s }) {
  return (
    <svg className="ui-wf-edges">
      {t.map((t) => {
        let a = edgeGeometry(e, t);
        if (!a) return null;
        let c = e.find((e) => e.id === t.to),
          l = (e) => (e ? e.title.trim() || specOf(e).label : "node");
        return (
          <g key={t.id}>
            <path
              className="ui-wf-edge-hit"
              d={a.d}
              data-edge={t.id}
              tabIndex={-1}
              role="button"
              aria-label={`Connection from ${l(a.from)}${a.label ? ` (${a.label})` : ""} to ${l(c)}`}
              aria-keyshortcuts="Delete ArrowUp ArrowDown ArrowLeft ArrowRight"
              onKeyDown={(e) => o?.(e, t)}
              onFocus={() => s?.(t)}
            />
            <path className="ui-wf-edge" d={a.d} data-selected={r === t.id || undefined} aria-hidden="true" />
            {n.has(t.id) && <path className="ui-wf-edge ui-wf-edge--lit" d={a.d} pathLength={1} aria-hidden="true" />}
            {i?.edge === t.id && <TravelDot key={`${t.id}-trail`} d={a.d} kind={i.kind} />}
          </g>
        );
      })}
      {a && (
        <path
          aria-hidden="true"
          className="ui-wf-edge ui-wf-edge--draft"
          data-snapped={a.snapped || undefined}
          d={edgePath(a.x1, a.y1, a.x2, a.y2)}
        />
      )}
    </svg>
  );
}
function EdgeTags({ nodes: e, edges: t }) {
  return (
    <>
      {t.map((t) => {
        let n = edgeGeometry(e, t);
        if (!n?.label) return null;
        let r = edgePointAt(n.o.x, n.o.y, n.i.x, n.i.y, 0.42);
        return (
          <span
            key={t.id}
            className="ui-wf-edge-tag"
            style={{
              left: r.x,
              top: r.y,
            }}
            aria-hidden="true"
          >
            {n.label}
          </span>
        );
      })}
    </>
  );
}
function TravelDot({ d: e, kind: t }) {
  let n = useRef(null),
    r = useRef(null),
    i = useId();
  return (
    useEffect(() => {
      let e = n.current,
        t = r.current;
      if (!e || !t) return;
      let i = e.getTotalLength();
      if (!i) return;
      let a = i * 0.5,
        o = (e) => (e < 0.5 ? 4 * e * e * e : 1 - (-2 * e + 2) ** 3 / 2),
        s = performance.now(),
        c = 0,
        l = (n) => {
          let r = Math.min((n - s) / TRAVEL_MS, 1),
            u = o(r) * i,
            d = Math.max(0, u - a);
          e.setAttribute("stroke-dasharray", `${d} 0 ${u - d} ${i}`);
          let f = e.getPointAtLength(d),
            p = e.getPointAtLength(u);
          (t.setAttribute("x1", `${f.x}`),
            t.setAttribute("y1", `${f.y}`),
            t.setAttribute("x2", `${p.x}`),
            t.setAttribute("y2", `${p.y}`),
            r < 1 && (c = requestAnimationFrame(l)));
        };
      return (
        e.setAttribute("stroke-dasharray", `0 ${i}`),
        (c = requestAnimationFrame(l)),
        () => cancelAnimationFrame(c)
      );
    }, [e]),
    (
      <g className="ui-wf-flow" data-kind={t}>
        <defs>
          <linearGradient ref={r} id={i} gradientUnits="userSpaceOnUse">
            <stop offset="0%" className="ui-wf-flow__stop" stopOpacity={0} />
            <stop offset="100%" className="ui-wf-flow__stop" stopOpacity={1} />
          </linearGradient>
        </defs>
        <path ref={n} className="ui-wf-flow__line" d={e} stroke={`url(#${i})`} />
      </g>
    )
  );
}
const initialsOf = (e) => {
  let t = e
    .trim()
    .split(/\s+/)
    .filter((e, t, n) => e && !(t > 0 && t === n.length - 1 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(e)));
  if (!t.length) return "?";
  let n = firstLetter(t[0]);
  return (t.length > 1 && !/[\u3040-\u9fff]/.test(n) ? n + firstLetter(t[t.length - 1]) : n).toUpperCase();
};
function CommentPin({ comment: e, author: t, onChange: n, onDelete: r, onResolve: i, scale: a }) {
  let o = useRef(null),
    s = initialsOf(t),
    c = useRef(null),
    l = (t) => {
      if (!e.text.trim()) return r();
      (n({
        open: false,
        posted: true,
      }),
        t &&
          requestAnimationFrame(() =>
            document.querySelector(`[data-pin="${e.id}"]`)?.focus({
              preventScroll: true,
            }),
          ));
    },
    u = useRef(l);
  return (
    (u.current = l),
    useEffect(() => {
      if (!e.open) return;
      let t = (e) => !o.current?.contains(e.target) && u.current(false),
        n = requestAnimationFrame(() => document.addEventListener("pointerdown", t));
      return () => {
        (cancelAnimationFrame(n), document.removeEventListener("pointerdown", t));
      };
    }, [e.open]),
    useEffect(() => {
      if (!e.open) return;
      let t = requestAnimationFrame(() => {
        let e = o.current?.querySelector("textarea");
        (e?.focus({
          preventScroll: true,
        }),
          e?.setSelectionRange(e.value.length, e.value.length));
      });
      return () => cancelAnimationFrame(t);
    }, [e.open]),
    e.open ? (
      <div
        ref={o}
        className="ui-wf-comment"
        role="group"
        aria-label={`Comment by ${t}`}
        style={{
          left: e.x,
          top: e.y,
        }}
        onKeyDown={(e) => {
          e.key === "Escape" && (e.preventDefault(), e.stopPropagation(), l(true));
        }}
      >
        <div className="ui-wf-comment__head">
          <button
            type="button"
            className="ui-wf-comment__who"
            aria-expanded
            aria-label={`Collapse comment by ${t}`}
            onClick={() => l(true)}
          >
            <span className="ui-wf-pin ui-wf-pin--small" aria-hidden="true">
              {s}
            </span>
            <b title={t}>{t}</b>
            <small>now</small>
          </button>
          {e.posted ? (
            <button
              type="button"
              className="ui-wf-comment__act"
              aria-label="Close comment"
              data-tip="Close"
              onClick={() => l(true)}
            >
              <Icon icon={CancelIcon} size={14} />
            </button>
          ) : (
            <button
              type="button"
              className="ui-wf-comment__act"
              aria-label="Post comment"
              data-tip="Post"
              disabled={!e.text.trim()}
              onClick={() => l(true)}
            >
              <Icon icon={Tick02Icon} size={14} />
            </button>
          )}
        </div>
        <textarea
          value={e.text}
          rows={3}
          aria-label="Comment"
          aria-description="Enter posts, Shift+Enter starts a new line"
          placeholder="Add a comment…"
          onChange={(e) =>
            n({
              text: e.target.value,
            })
          }
          onKeyDown={(t) => {
            t.key !== "Enter" ||
              t.shiftKey ||
              t.nativeEvent.isComposing ||
              (t.preventDefault(), e.text.trim() && l(true));
          }}
        />
        {e.posted && (
          <div className="ui-wf-comment__foot">
            <button type="button" className="ui-wf-btn" onClick={r}>
              Delete
            </button>
            <button type="button" className="ui-wf-btn ui-wf-btn--primary" disabled={!e.text.trim()} onClick={i}>
              Resolve
            </button>
          </div>
        )}
      </div>
    ) : (
      <button
        type="button"
        className="ui-wf-pin"
        data-pin={e.id}
        style={{
          left: e.x,
          top: e.y,
        }}
        aria-label={`Comment by ${t}: ${e.text}`}
        aria-expanded={false}
        aria-description="Drag or use the arrow keys to move it"
        title={e.text}
        onPointerDown={(t) => {
          t.button === 0 &&
            (t.stopPropagation(),
            t.currentTarget.setPointerCapture(t.pointerId),
            (c.current = {
              sx: t.clientX,
              sy: t.clientY,
              ox: e.x,
              oy: e.y,
              k: a(),
              moved: false,
            }));
        }}
        onPointerMove={(e) => {
          let t = c.current;
          if (!t) return;
          let r = e.clientX - t.sx,
            i = e.clientY - t.sy;
          (!t.moved && Math.hypot(r, i) < 4) ||
            ((t.moved = true),
            n({
              x: Math.round(t.ox + r / t.k),
              y: Math.round(t.oy + i / t.k),
            }));
        }}
        onPointerUp={() => {
          let e = c.current;
          ((c.current = null),
            e &&
              !e.moved &&
              n({
                open: true,
              }));
        }}
        onPointerCancel={() => (c.current = null)}
        onKeyDown={(t) => {
          let r = t.shiftKey ? 50 : 10,
            i = {
              ArrowLeft: [-r, 0],
              ArrowRight: [r, 0],
              ArrowUp: [0, -r],
              ArrowDown: [0, r],
            }[t.key];
          i
            ? (t.preventDefault(),
              t.stopPropagation(),
              n({
                x: e.x + i[0],
                y: e.y + i[1],
              }))
            : (t.key === "Enter" || t.key === " ") &&
              (t.preventDefault(),
              n({
                open: true,
              }));
        }}
      >
        {s}
      </button>
    )
  );
}
function Toolbar({
  tool: e,
  zoom: t,
  paletteOpen: n,
  running: r,
  disabled: i,
  onTool: a,
  onPalette: o,
  onFit: s,
  onZoom: c,
  onZoomReset: l,
  onRun: u,
}) {
  let d = (e, t, n, r = {}) => (
    <button
      type="button"
      className={["ui-wf-tb__btn", r.className].filter(Boolean).join(" ")}
      aria-label={e}
      aria-pressed={r.pressed}
      aria-keyshortcuts={r.key}
      data-tip={r.key ? `${e}  ${r.key}` : e}
      onClick={n}
    >
      <Icon icon={t} size={16} />
    </button>
  );
  return (
    <div className="ui-wf-tb" role="toolbar" aria-label="Canvas">
      {d("Add node", PlusSignIcon, o, {
        pressed: n,
        className: "ui-wf-tb__add",
      })}
      <span className="ui-wf-tb__sep" aria-hidden="true" />
      {d("Select", CursorIcon, () => a("select"), {
        pressed: e === "select",
        key: "V",
      })}
      {d("Comment", CommentAddIcon, () => a(e === "comment" ? "select" : "comment"), {
        pressed: e === "comment",
        key: "C",
        className: "ui-wf-tb__comment",
      })}
      <span className="ui-wf-tb__sep" aria-hidden="true" />
      {d("Fit to view", FitToScreenIcon, s, {
        key: "⇧1",
      })}
      {d("Zoom out", MinusSignIcon, () => c(1 / 1.2), {
        key: "-",
      })}
      <button
        type="button"
        className="ui-wf-tb__zoom"
        aria-label={`Zoom ${Math.round(t * 100)}%, reset to 100%`}
        data-tip="Reset to 100%"
        onClick={l}
      >
        {Math.round(t * 100)}%
      </button>
      {d("Zoom in", PlusSignIcon, () => c(1.2), {
        key: "+",
      })}
      <span className="ui-wf-tb__sep" aria-hidden="true" />
      <button
        type="button"
        className="ui-wf-tb__btn ui-wf-tb__run"
        aria-label={r ? "Running…" : "Run workflow"}
        data-tip={r ? "Running…" : "Run test"}
        disabled={i}
        onClick={u}
      >
        {r ? <RunSpinner /> : <Icon icon={PlayIcon} size={14} stroke={2.2} />}
      </button>
    </div>
  );
}
const runTabIcons = {
    Payload: CodeIcon,
    Triggers: FlashIcon,
    Errors: Alert02Icon,
    Timeline: Clock01Icon,
    Runs: PlayCircleIcon,
  },
  runTabs = ["Payload", "Triggers", "Errors", "Timeline", "Runs"];
function RunPanel({
  open: e,
  height: t,
  maxHeight: n,
  tab: r,
  runs: i,
  nodes: o,
  errors: s,
  announce: c,
  onTab: l,
  onResize: u,
  onResizing: d,
  onClose: f,
  onRun: p,
  onPick: h,
  onOpenSettings: g,
}) {
  let [_, y] = useState([]),
    b = useRef(null),
    S = i[0],
    C = !!S && S.at < S.steps.length,
    ee = S ? S.steps.slice(0, S.at).filter((e) => e.error) : [],
    T = s.length + ee.length,
    D = Math.max(160, n),
    O = o.filter((e) => specOf(e).kind === "trigger"),
    te = (e, t, n) => {
      let r = n < e.at ? (t.error ? "failed" : "done") : "running";
      return (
        <li key={`${e.id}-${t.node}`} className="ui-wf-step" data-state={r}>
          <button
            type="button"
            className="ui-wf-step__row"
            aria-label={`${t.title}, ${kindLabels[t.kind]}, step ${n + 1} of ${e.steps.length}, ${r === "running" ? "running" : r === "failed" ? `failed after ${formatMs(t.ms)}` : `done in ${formatMs(t.ms)}, ${formatCredits(t.credits)}`}`}
            onClick={() => h(t.node)}
          >
            <span className="ui-wf-step__mark">
              {r === "done" ? <DoneMark /> : r === "failed" ? <FailedMark /> : <RunSpinner />}
            </span>
            <span className="ui-wf-step__name" title={t.title} dir="auto">
              {t.title}
            </span>
            <KindBadge kind={t.kind} />
            <span className="ui-wf-count">
              {n + 1}/{e.steps.length}
            </span>
            <span className="ui-wf-step__time">{r === "running" ? "Running…" : formatMs(t.ms)}</span>
            <span
              className="ui-wf-step__cost"
              title={r === "running" ? undefined : `${formatCredits(t.credits)} ${formatUsd(t.credits)}`}
            >
              {r === "running" ? "" : formatCredits(t.credits)}
            </span>
          </button>
          {r === "failed" && (
            <p className="ui-wf-step__error" title={t.error} dir="auto">
              {t.error}
            </p>
          )}
        </li>
      );
    },
    ne = (e) => {
      let t = e.steps.slice(0, e.at);
      return {
        ms: t.reduce((e, t) => e + t.ms, 0),
        credits: t.reduce((e, t) => e + t.credits, 0),
      };
    };
  return (
    <section className="ui-wf-run" data-open={e || undefined} aria-label="Run" inert={!e} aria-hidden={!e || undefined}>
      <div
        className="ui-wf-run__grip"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize run panel"
        aria-valuenow={Math.round(t)}
        aria-valuemin={160}
        aria-valuemax={Math.round(D)}
        tabIndex={0}
        onPointerDown={(e) => {
          let n = e.currentTarget;
          (n.setPointerCapture(e.pointerId),
            (b.current = {
              y: e.clientY,
              h: t,
              s: n.getBoundingClientRect().width / n.offsetWidth || 1,
            }),
            d(true));
        }}
        onPointerMove={(e) => {
          let t = b.current;
          t && u(clamp(t.h - (e.clientY - t.y) / t.s, 160, D));
        }}
        onPointerUp={() => {
          ((b.current = null), d(false));
        }}
        onPointerCancel={() => {
          ((b.current = null), d(false));
        }}
        onDoubleClick={() => u(280)}
        onKeyDown={(e) => {
          let n = e.shiftKey ? 64 : 16;
          if (e.key === "ArrowUp") u(clamp(t + n, 160, D));
          else if (e.key === "ArrowDown") u(clamp(t - n, 160, D));
          else if (e.key === "Home") u(160);
          else if (e.key === "End") u(D);
          else return;
          e.preventDefault();
        }}
      />
      <header className="ui-wf-run__head">
        <div
          className="ui-wf-tabs"
          role="tablist"
          aria-label="Run details"
          onKeyDown={(e) => rovingKey(e, runTabs, r, l)}
        >
          {runTabs.map((e) => (
            <button
              key={e}
              type="button"
              role="tab"
              id={`ui-wf-tab-${e}`}
              aria-selected={r === e}
              aria-controls="ui-wf-run-body"
              tabIndex={r === e ? 0 : -1}
              onClick={() => l(e)}
            >
              <Icon icon={runTabIcons[e]} size={14} />
              <span>{e}</span>
              {e === "Errors" && T > 0 && <span className="ui-wf-tabs__count">{intFormat.format(T)}</span>}
            </button>
          ))}
        </div>
        <button type="button" className="ui-as-icon-btn" aria-label="Close run panel" onClick={f}>
          <Icon icon={CancelIcon} size={15} />
        </button>
      </header>
      <div className="ui-wf-run__body" id="ui-wf-run-body" role="tabpanel" aria-labelledby={`ui-wf-tab-${r}`}>
        {(() => {
          if (r === "Payload")
            return (
              <div className="ui-wf-run__pad">
                <span className="ui-wf-label">Test payload</span>
                <pre className="ui-wf-code">{JSON.stringify(samplePayload, null, 2)}</pre>
              </div>
            );
          if (r === "Triggers")
            return O.length ? (
              <ul className="ui-wf-list">
                {O.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="ui-wf-list__row" onClick={() => g(e.id)}>
                      <Icon icon={specOf(e).icon} size={15} />
                      <span className="ui-wf-step__name" title={e.title}>
                        {e.title || specOf(e).label}
                      </span>
                      <span className="ui-wf-list__meta">{e.config?.source ?? "No source"}</span>
                      <span
                        className="ui-wf-tag"
                        data-tone={isSetUp(e) ? (e.config?.active === false ? undefined : "ok") : "warn"}
                      >
                        {isSetUp(e) ? (e.config?.active === false ? "Paused" : "Active") : "Not configured"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                bare
                title="No triggers"
                text="A workflow starts with a trigger – add one from the palette."
              />
            );
          if (r === "Errors")
            return T ? (
              <ul className="ui-wf-list">
                {ee.map((e) => (
                  <li key={`run-${e.node}`}>
                    <button type="button" className="ui-wf-list__row ui-wf-list__row--error" onClick={() => g(e.node)}>
                      <Icon icon={Alert02Icon} size={15} />
                      <span className="ui-wf-step__name" title={e.title} dir="auto">
                        {e.title}
                      </span>
                      <span className="ui-wf-list__meta" title={e.error} dir="auto">
                        {e.error}
                      </span>
                      <span className="ui-wf-tag" data-tone="warn">
                        Failed
                      </span>
                    </button>
                  </li>
                ))}
                {s.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="ui-wf-list__row" onClick={() => g(e.id)}>
                      <Icon icon={Alert02Icon} size={15} />
                      <span className="ui-wf-step__name" title={e.title}>
                        {e.title || specOf(e).label}
                      </span>
                      <span className="ui-wf-list__meta">Has no source yet – runs skip it</span>
                      <span className="ui-wf-tag" data-tone="warn">
                        Not configured
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState bare title="No errors" text="Every node is set up – the last run went through cleanly." />
            );
          if (r === "Timeline") {
            if (!S?.steps.length)
              return (
                <EmptyState bare title="No timeline yet" text="Run the workflow to see how long each step takes." />
              );
            let e = S.steps.reduce((e, t) => e + t.ms, 0) || 1,
              t = 0;
            return (
              <ul className="ui-wf-timeline">
                {S.steps.map((n, r) => {
                  let i = (t / e) * 100;
                  return (
                    (t += n.ms),
                    (
                      <li key={n.node} data-state={r < S.at ? "done" : r === S.at ? "running" : "waiting"}>
                        <span className="ui-wf-step__name" title={n.title}>
                          {n.title}
                        </span>
                        <span className="ui-wf-timeline__track">
                          <i
                            style={{
                              left: `${i}%`,
                              width: `max(3px, ${(n.ms / e) * 100}%)`,
                            }}
                          />
                        </span>
                        <span className="ui-wf-step__time">{r < S.at ? formatMs(n.ms) : ""}</span>
                      </li>
                    )
                  );
                })}
              </ul>
            );
          }
          return i.length ? (
            <div className="ui-wf-runs">
              {i.map((e, t) => {
                let n = ne(e),
                  r = e.at < e.steps.length,
                  i = t === 0 ? _.includes(e.id) : !_.includes(-e.id);
                return (
                  <section key={e.id} className="ui-wf-runs__run">
                    <button
                      type="button"
                      className="ui-wf-runs__head"
                      aria-expanded={!i}
                      onClick={() =>
                        y((n) =>
                          t === 0
                            ? n.includes(e.id)
                              ? n.filter((t) => t !== e.id)
                              : [...n, e.id]
                            : n.includes(-e.id)
                              ? n.filter((t) => t !== -e.id)
                              : [...n, -e.id],
                        )
                      }
                    >
                      <span className="ui-wf-step__mark">
                        {r ? (
                          <RunSpinner />
                        ) : e.steps[e.steps.length - 1]?.error ? (
                          <FailedMark />
                        ) : e.steps.length ? (
                          <DoneMark />
                        ) : (
                          <Icon icon={Alert02Icon} size={14} />
                        )}
                      </span>
                      <Icon icon={ArrowRight01Icon} size={12} />
                      <b>Test run</b>
                      <span className="ui-wf-runs__id">#{e.id}</span>
                      <span className="ui-wf-list__meta">{e.started}</span>
                      <span className="ui-wf-step__time">{e.steps.length ? formatMs(n.ms) : ""}</span>
                      <span className="ui-wf-step__cost" title={formatUsd(n.credits)}>
                        {e.steps.length ? formatCredits(n.credits) : "No trigger to start from"}
                      </span>
                    </button>
                    {!i && e.steps.length > 0 && (
                      <ol className="ui-wf-steps">
                        {e.steps.slice(0, Math.min(e.at + 1, e.steps.length)).map((t, n) => te(e, t, n))}
                      </ol>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <EmptyState bare title="No runs yet" text="Press Run to test the workflow with the sample payload." />
          );
        })()}
      </div>
      <span className="ui-wf-sr" role="status" aria-live="polite" aria-atomic="true">
        {c}
      </span>
      <footer className="ui-wf-run__foot">
        <button type="button" className="ui-wf-btn" disabled={C} onClick={p}>
          {C ? <RunSpinner /> : <Icon icon={ArrowRight01Icon} size={14} />}
          {C ? "Running…" : i.length ? "Run again" : "Start test run"}
        </button>
      </footer>
    </section>
  );
}
function PickField({ label: e, value: t, items: n }) {
  return (
    <div className="ui-wf-field">
      <span className="ui-wf-field__label">{e}</span>
      <Select
        className="ui-wf-pick"
        aria-label={e}
        value={t ?? null}
        options={n.map((e) => ({
          value: e.label,
          label: e.label,
          description: e.description,
          icon: e.logo ?? (e.icon ? <Icon icon={e.icon} size={16} /> : undefined),
        }))}
        onChange={(e) => n.find((t) => t.label === e)?.onSelect?.()}
      />
    </div>
  );
}
const SwitchField = ({ label: e, checked: t, onChange: n }) => (
  <Switch className="ui-wf-switch" size="sm" label={e} checked={t} onChange={(e) => n(e.target.checked)} />
);
function NodeSettings({
  node: e,
  sheet: t,
  panelRef: n,
  nodes: r,
  edges: i,
  onConnect: o,
  onDisconnect: s,
  onChange: c,
  onConfig: u,
  onRemove: d,
  onClose: f,
}) {
  let p = specOf(e),
    m = e.config ?? {},
    h = isSetUp(e),
    _ = m.exts ?? [],
    y = m.fileMode ?? "all",
    b = JSON.stringify(
      {
        [slugify(e.title || p.label)]: {
          type: p.type === "upload" ? "document_upload" : p.type,
          executed_at: "2026-11-05T09:41:12.084Z",
          node_id: `${e.id}-4f7a-97d3-7fd05d7ea6b6`,
          ...(p.type === "upload"
            ? {
                file: {
                  name: "contract.pdf",
                  extension: ".pdf",
                  size: 184320,
                },
              }
            : {}),
          ...(p.type === "signup"
            ? {
                user: samplePayload.user,
              }
            : {}),
          ...(p.kind === "agent"
            ? {
                segment: "Mid-market",
                confidence: 0.92,
              }
            : {}),
          ...(p.type === "http"
            ? {
                status: 200,
                company: {
                  name: "Brightline",
                  employees: 140,
                },
              }
            : {}),
          ...(p.type === "branch"
            ? {
                matched: "yes",
              }
            : {}),
          ...(p.type === "database"
            ? {
                record_id: "cus_31a9",
              }
            : {}),
          ...(p.type === "notify"
            ? {
                delivered: true,
              }
            : {}),
        },
      },
      null,
      2,
    ),
    C = (e, t, n, r = {}) => (
      <label className="ui-wf-field">
        <span className="ui-wf-field__label">{e}</span>
        {r.area ? (
          <TextArea
            className="ui-wf-text"
            inputClassName={r.mono ? "ui-wf-mono" : undefined}
            minRows={4}
            maxRows={12}
            value={t}
            placeholder={r.placeholder}
            onChange={(e) => n(e.target.value)}
          />
        ) : (
          <TextField
            className="ui-wf-text"
            inputClassName={r.mono ? "ui-wf-mono" : undefined}
            value={t}
            placeholder={r.placeholder}
            onChange={(e) => n(e.target.value)}
          />
        )}
      </label>
    );
  return (
    <aside
      ref={n}
      className="ui-wf-set"
      data-sheet={t || undefined}
      tabIndex={-1}
      aria-labelledby="ui-wf-set-title"
      role={t ? "dialog" : "region"}
      aria-modal={t || undefined}
      onKeyDown={t ? trapTab : undefined}
    >
      <header className="ui-wf-set__head">
        <span
          className="ui-wf-node__tile"
          data-tone={p.kind === "trigger" ? (h ? "set" : "warn") : undefined}
          aria-hidden="true"
        >
          <Icon icon={p.icon} size={15} />
        </span>
        <span className="ui-wf-set__title">
          <b id="ui-wf-set-title" title={e.title || p.label}>
            {e.title || p.label}
          </b>
          <small>
            {kindLabels[p.kind]}
            {" · "}
            {p.label}
          </small>
        </span>
        <button type="button" className="ui-as-icon-btn" aria-label={`Remove ${e.title || p.label}`} onClick={d}>
          <Icon icon={Delete02Icon} size={15} />
        </button>
        <button type="button" className="ui-as-icon-btn" aria-label="Close settings" onClick={f}>
          <Icon icon={CancelIcon} size={15} />
        </button>
      </header>
      <div className="ui-wf-set__body">
        {p.kind === "trigger" && (
          <>
            {!h && (
              <p className="ui-wf-note">
                <Icon icon={Alert02Icon} size={14} />
                Choose where events come from – until then, runs skip this trigger.
              </p>
            )}
            <PickField
              label="Trigger source"
              value={m.source}
              icon={triggerSources.find((e) => e.label === m.source)?.icon ?? FlashIcon}
              items={triggerSources.map((e) => ({
                label: e.label,
                icon: e.icon,
                checked: e.label === m.source,
                onSelect: () =>
                  u({
                    source: e.label,
                  }),
              }))}
            />
            {p.type === "upload" && (
              <div className="ui-wf-field">
                <span className="ui-wf-field__label" id="ui-wf-ext-label">
                  File extensions
                </span>
                <div
                  className="ui-wf-radios"
                  role="radiogroup"
                  aria-labelledby="ui-wf-ext-label"
                  onKeyDown={(e) =>
                    rovingKey(e, ["all", "specific"], y, (e) =>
                      u({
                        fileMode: e,
                      }),
                    )
                  }
                >
                  {[
                    ["all", "All file types"],
                    ["specific", "Specific file types"],
                  ].map(([e, t]) => (
                    <button
                      key={e}
                      type="button"
                      role="radio"
                      aria-checked={y === e}
                      tabIndex={y === e ? 0 : -1}
                      onClick={() =>
                        u({
                          fileMode: e,
                        })
                      }
                    >
                      <span className="ui-wf-radio" aria-hidden="true" />
                      {t}
                    </button>
                  ))}
                </div>
                <div className="ui-wf-chips" data-off={y === "all" || undefined} role="group" aria-label="File types">
                  {fileExtensions.map((e) => {
                    let t = _.includes(e);
                    return (
                      <FileChip
                        key={e}
                        name={e}
                        picked={t}
                        disabled={y === "all"}
                        onToggle={() =>
                          u({
                            exts: t ? _.filter((t) => t !== e) : [..._, e],
                          })
                        }
                      />
                    );
                  })}
                </div>
              </div>
            )}
            <div className="ui-wf-group">
              <span className="ui-wf-label">Options</span>
              <SwitchField
                label="Trigger active"
                checked={m.active !== false}
                onChange={(e) =>
                  u({
                    active: e,
                  })
                }
              />
              {C(
                "Display name",
                e.title,
                (e) =>
                  c({
                    title: e,
                  }),
                {
                  placeholder: p.label,
                },
              )}
            </div>
          </>
        )}
        {p.kind === "agent" && (
          <>
            <PickField
              label="Model"
              value={m.model ?? "Auto"}
              icon={agentModels.find((e) => e.label === (m.model ?? "Auto"))?.icon}
              items={agentModels.map((e) => ({
                label: e.label,
                description: e.description,
                icon: e.icon,
                checked: e.label === (m.model ?? "Auto"),
                onSelect: () =>
                  u({
                    model: e.label,
                  }),
              }))}
            />
            {C(
              "Instructions",
              m.instructions ?? "",
              (e) =>
                u({
                  instructions: e,
                }),
              {
                area: true,
                placeholder: "What should the agent do with the run's data?",
              },
            )}
            <div className="ui-wf-field">
              <span className="ui-wf-field__label">Tools</span>
              <div className="ui-wf-chips" role="group" aria-label="Tools">
                {agentTools.map((e) => {
                  let t = (m.tools ?? []).includes(e);
                  return (
                    <button
                      key={e}
                      type="button"
                      className="ui-wf-chip"
                      aria-pressed={t}
                      onClick={() =>
                        u({
                          tools: t ? (m.tools ?? []).filter((t) => t !== e) : [...(m.tools ?? []), e],
                        })
                      }
                    >
                      {e}
                      {t && <Icon icon={CancelIcon} size={10} stroke={2.2} />}
                    </button>
                  );
                })}
              </div>
            </div>
            {C(
              "Display name",
              e.title,
              (e) =>
                c({
                  title: e,
                }),
              {
                placeholder: p.label,
              },
            )}
          </>
        )}
        {p.type === "http" && (
          <>
            <div className="ui-wf-row">
              <PickField
                label="Method"
                value={m.method ?? "GET"}
                items={httpMethods.map((e) => ({
                  label: e,
                  icon: Globe02Icon,
                  checked: e === (m.method ?? "GET"),
                  onSelect: () =>
                    u({
                      method: e,
                    }),
                }))}
              />
              {C(
                "URL",
                m.url ?? "",
                (e) =>
                  u({
                    url: e,
                  }),
                {
                  mono: true,
                  placeholder: "https://…",
                },
              )}
            </div>
            {C(
              "Display name",
              e.title,
              (e) =>
                c({
                  title: e,
                }),
              {
                placeholder: p.label,
              },
            )}
          </>
        )}
        {p.type === "branch" && (
          <>
            <div className="ui-wf-field">
              <span className="ui-wf-field__label">Go to Yes when</span>
              {(m.conditions ?? []).map((e, t) => (
                <div key={t} className="ui-wf-cond">
                  <TextField
                    className="ui-wf-text"
                    inputClassName="ui-wf-mono"
                    aria-label={`Condition ${t + 1} field`}
                    value={e.field}
                    onChange={(e) =>
                      u({
                        conditions: (m.conditions ?? []).map((n, r) =>
                          r === t
                            ? {
                                ...n,
                                field: e.target.value,
                              }
                            : n,
                        ),
                      })
                    }
                  />
                  <Select
                    className="ui-wf-pick"
                    aria-label={`Condition ${t + 1} operator`}
                    value={e.op}
                    options={[
                      ["equals", "equals", Tick02Icon],
                      ["not", "is not", CancelIcon],
                      ["contains", "contains", Search01Icon],
                    ].map(([e, t, n]) => ({
                      value: e,
                      label: t,
                      icon: <Icon icon={n} size={16} />,
                    }))}
                    onChange={(e) =>
                      u({
                        conditions: (m.conditions ?? []).map((n, r) =>
                          r === t
                            ? {
                                ...n,
                                op: e,
                              }
                            : n,
                        ),
                      })
                    }
                  />
                  <TextField
                    className="ui-wf-text"
                    aria-label={`Condition ${t + 1} value`}
                    placeholder="Value"
                    value={e.value}
                    onChange={(e) =>
                      u({
                        conditions: (m.conditions ?? []).map((n, r) =>
                          r === t
                            ? {
                                ...n,
                                value: e.target.value,
                              }
                            : n,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    className="ui-as-icon-btn"
                    aria-label={`Remove condition ${t + 1}`}
                    disabled={(m.conditions ?? []).length < 2}
                    onClick={() =>
                      u({
                        conditions: (m.conditions ?? []).filter((e, n) => n !== t),
                      })
                    }
                  >
                    <Icon icon={CancelIcon} size={13} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="ui-wf-btn ui-wf-btn--quiet"
                onClick={() =>
                  u({
                    conditions: [
                      ...(m.conditions ?? []),
                      {
                        field: "customer.seats",
                        op: "equals",
                        value: "",
                      },
                    ],
                  })
                }
              >
                <Icon icon={PlusSignIcon} size={13} />
                Add condition
              </button>
            </div>
            {C(
              "Display name",
              e.title,
              (e) =>
                c({
                  title: e,
                }),
              {
                placeholder: p.label,
              },
            )}
          </>
        )}
        {p.type === "database" && (
          <>
            <PickField
              label="Table"
              value={m.table}
              icon={Table01Icon}
              items={["Customers", "Companies", "Signups"].map((e) => ({
                label: e,
                icon: Table01Icon,
                checked: e === m.table,
                onSelect: () =>
                  u({
                    table: e,
                  }),
              }))}
            />
            <PickField
              label="Operation"
              value={m.operation ?? "Insert"}
              items={[
                ["Insert", PlusSignIcon],
                ["Update", ArrowRight01Icon],
                ["Upsert", DatabaseIcon],
              ].map(([e, t]) => ({
                label: e,
                icon: t,
                checked: e === (m.operation ?? "Insert"),
                onSelect: () =>
                  u({
                    operation: e,
                  }),
              }))}
            />
            {C(
              "Display name",
              e.title,
              (e) =>
                c({
                  title: e,
                }),
              {
                placeholder: p.label,
              },
            )}
          </>
        )}
        {(p.type === "notify" || p.type === "email") && (
          <>
            {C(
              p.type === "email" ? "To" : "Channel",
              m.channel ?? "",
              (e) =>
                u({
                  channel: e,
                }),
              {
                mono: true,
                placeholder: p.type === "email" ? "team@northwind.dev" : "#channel",
              },
            )}
            {C(
              "Message",
              m.message ?? "",
              (e) =>
                u({
                  message: e,
                }),
              {
                area: true,
                placeholder: "Use {{fields}} from the run",
              },
            )}
            {C(
              "Display name",
              e.title,
              (e) =>
                c({
                  title: e,
                }),
              {
                placeholder: p.label,
              },
            )}
          </>
        )}
        {p.kind !== "trigger" &&
          p.kind !== "agent" &&
          !["http", "branch", "database", "notify", "email"].includes(p.type) && (
            <>
              <p className="ui-wf-set__about">{p.description}</p>
              {C(
                "Display name",
                e.title,
                (e) =>
                  c({
                    title: e,
                  }),
                {
                  placeholder: p.label,
                },
              )}
            </>
          )}
        {portsOf(e).length > 0 && (
          <div className="ui-wf-group">
            <span className="ui-wf-label">Connections</span>
            {portsOf(e).map((t) => {
              let n = i.filter((n) => n.from === e.id && n.port === t.id),
                c = r.filter((t) => t.id !== e.id && canReceive(t) && !n.some((e) => e.to === t.id));
              return (
                <div key={t.id} className="ui-wf-conns">
                  {t.label && <span className="ui-wf-field__label">{t.label}</span>}
                  {n.map((e) => {
                    let t = r.find((t) => t.id === e.to);
                    return t ? (
                      <span key={e.id} className="ui-wf-conn">
                        <Icon icon={specOf(t).icon} size={14} />
                        <span title={t.title || specOf(t).label}>{t.title || specOf(t).label}</span>
                        <button
                          type="button"
                          className="ui-as-icon-btn"
                          aria-label={`Disconnect ${t.title || specOf(t).label}`}
                          onClick={() => s(e.id)}
                        >
                          <Icon icon={CancelIcon} size={13} />
                        </button>
                      </span>
                    ) : null;
                  })}
                  <ShellMenu
                    className="ui-wf-select"
                    title={c.length ? "Connect to" : undefined}
                    items={
                      c.length
                        ? c.map((e) => ({
                            label: e.title || specOf(e).label,
                            description: kindLabels[specOf(e).kind],
                            icon: specOf(e).icon,
                            onSelect: () => o(t.id, e.id),
                          }))
                        : [
                            {
                              label: "No other node can take it",
                              icon: Alert02Icon,
                            },
                          ]
                    }
                    trigger={({ open: e, toggle: t }) => (
                      <button
                        type="button"
                        className="ui-wf-btn ui-wf-btn--quiet"
                        aria-haspopup="menu"
                        aria-expanded={e}
                        onClick={t}
                      >
                        <Icon icon={LinkIcon} size={13} />
                        Connect to…
                      </button>
                    )}
                  />
                </div>
              );
            })}
          </div>
        )}
        <div className="ui-wf-field">
          <span className="ui-wf-field__label">
            {"Output schema "}
            <small>Example data</small>
          </span>
          <pre className="ui-wf-code" tabIndex={0} aria-label="Output schema, example data">
            {b}
          </pre>
        </div>
      </div>
    </aside>
  );
}
function gridStep(e) {
  let t = 20 * e;
  for (; t < 16;) t *= 2;
  return t;
}

export { samplePalette, sampleNodes, sampleEdges, samplePayload, paletteItems, NODE_W, NODE_H };
