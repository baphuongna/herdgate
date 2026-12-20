/* eslint-disable @typescript-eslint/ban-ts-comment, react-hooks/refs, react-hooks/preserve-manual-memoization, react/display-name, prefer-const, @typescript-eslint/no-unused-expressions --
   kept exactly as upstream wrote it so the canvas, trace and drawer behave the same; measured against the upstream site. */
// @ts-nocheck -- faithful conversion of upstream's minified agent-orchestration chunk (~4 000 lines of canvas, trace, drawer and run simulation); the typed API is in ./index.tsx.
/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ContextMap } from "../../components/context-map";
import {
  AnalyticsIcon,
  AppShell,
  Book02Icon,
  CheckListIcon,
  DashboardSquare02Icon,
  EmptyState,
  Icon,
  Loading,
  QuoteDownIcon,
  SettingsIcon,
  ShellMenu,
  Skeleton,
  Spinner,
  UserMultiple02Icon,
  rovingKey,
  useToast,
} from "../app-shell";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Clock01Icon,
  Copy01Icon,
  File01Icon,
  Globe02Icon,
  Link01Icon,
  PlusSignIcon,
  Tick02Icon,
} from "../app-shell/icons";
import { Alert02Icon, PlayCircleIcon } from "../agent-chat-rail/icons";
import { Message01Icon, Task01Icon } from "../agent-activity/icons";
import { Cancel01Icon, CodeIcon } from "../agent-permissions/icons";
import { Coins01Icon } from "../agent-analytics/icons";
import {
  DatabaseIcon,
  FitToScreenIcon,
  MinusSignIcon,
  GitCompareIcon,
  WorkflowSquare01Icon,
} from "../workflow-builder/icons";
import { Layers01Icon } from "../brand-regions/icons";
import { Location01Icon, SparklesIcon } from "../agent-chat/icons";
import { PauseIcon } from "../agents/icons";
import { PlayIcon } from "../evals/icons";
import { RepeatIcon } from "../agent-run/icons";
import { Note01Icon, StopIcon } from "./icons";

let ChartIcon = [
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
        d: "M13 10L13 21",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.5",
        key: "1",
      },
    ],
    [
      "path",
      {
        d: "M18 13L18 21",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.5",
        key: "2",
      },
    ],
    [
      "path",
      {
        d: "M8 13L8 20",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.5",
        key: "3",
      },
    ],
    [
      "path",
      {
        d: "M21 7.98693C19.16 7.98693 17.1922 8.24252 15.8771 6.49346C14.3798 4.50218 11.6202 4.50218 10.1229 6.49346C8.80782 8.24252 6.84003 7.98693 5 7.98693H3",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.5",
        key: "4",
      },
    ],
  ],
  DownloadTraceIcon = [
    [
      "path",
      {
        d: "M2.99969 17.0002C2.99969 17.9302 2.99969 18.3952 3.10192 18.7767C3.37932 19.8119 4.18796 20.6206 5.22324 20.898C5.60474 21.0002 6.06972 21.0002 6.99969 21.0002L16.9997 21.0002C17.9297 21.0002 18.3947 21.0002 18.7762 20.898C19.8114 20.6206 20.6201 19.8119 20.8975 18.7767C20.9997 18.3952 20.9997 17.9302 20.9997 17.0002",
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
        d: "M16.4998 11.5002C16.4998 11.5002 13.1856 16.0002 11.9997 16.0002C10.8139 16.0002 7.49976 11.5002 7.49976 11.5002M11.9997 15.0002V3.00016",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.5",
        key: "1",
      },
    ],
  ],
  orchestrationNav = [
    {
      label: "Orchestrations",
      icon: WorkflowSquare01Icon,
    },
    {
      label: "Runs",
      icon: PlayCircleIcon,
      count: 3,
    },
    {
      label: "Agents",
      icon: UserMultiple02Icon,
    },
    {
      label: "Traces",
      icon: AnalyticsIcon,
    },
    {
      label: "Datasets",
      icon: DatabaseIcon,
    },
  ],
  orchestrationGroups = [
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
  sampleTools = [
    {
      id: "web",
      label: "Web search",
      icon: Globe02Icon,
    },
    {
      id: "browse",
      label: "Browser",
      icon: Link01Icon,
    },
    {
      id: "filings",
      label: "Filings API",
      icon: File01Icon,
    },
    {
      id: "sql",
      label: "SQL",
      icon: DatabaseIcon,
    },
    {
      id: "python",
      label: "Python",
      icon: CodeIcon,
    },
    {
      id: "charts",
      label: "Charts",
      icon: ChartIcon,
    },
    {
      id: "docs",
      label: "Docs",
      icon: Note01Icon,
    },
    {
      id: "cite",
      label: "Citations",
      icon: QuoteDownIcon,
    },
    {
      id: "handoff",
      label: "Handoff",
      icon: WorkflowSquare01Icon,
    },
    {
      id: "slack",
      label: "Slack",
      icon: Message01Icon,
    },
  ],
  sampleElapsed = 94e3,
  sampleAgents = [
    {
      id: "orch",
      name: "Orchestrator",
      role: "Orchestrator",
      task: "Write the Q4 market report on European e-bike makers",
      model: "Opus 5.5",
      maker: "anthropic",
      tools: ["handoff", "docs", "slack"],
      status: "running",
      start: 0,
      tokensIn: 38400,
      tokensOut: 6200,
      tokensCached: 22100,
      cost: 0.62,
      rate: {
        tokens: 90,
        cost: 0.0011,
      },
      tasks: [
        {
          task: "Split the brief into five parts",
          tool: "docs",
          result: "5 parts, 1 owner each",
          tokens: 4100,
          ms: 900,
        },
        {
          task: "Start the Researcher",
          tool: "handoff",
          result: "Brief handed over",
          tokens: 1200,
          ms: 140,
        },
        {
          task: "Start the Data analyst",
          tool: "handoff",
          result: "Brief handed over",
          tokens: 1100,
          ms: 160,
        },
        {
          task: "Start the Writer with the findings",
          tool: "handoff",
          result: "Brief handed over",
          tokens: 6800,
          ms: 180,
        },
        {
          task: "Start the Fact-checker",
          tool: "handoff",
          result: "58 claims to check",
          tokens: 3900,
          ms: 150,
        },
        {
          task: "Post progress to #market-research",
          tool: "slack",
          result: "Waiting on checks",
          tokens: 900,
          ms: 420,
          status: "running",
        },
      ],
    },
    {
      id: "research",
      parent: "orch",
      name: "Researcher",
      role: "Research",
      task: "Find what each maker sold, at what price, and why",
      model: "Sonnet 5.5",
      maker: "anthropic",
      tools: ["docs", "web"],
      status: "done",
      start: 1200,
      end: 41800,
      tokensIn: 52300,
      tokensOut: 7900,
      tokensCached: 18400,
      cost: 0.27,
      tasks: [
        {
          task: "Plan three research tracks",
          tool: "docs",
          result: "Search, filings, competitors",
          tokens: 2600,
          ms: 600,
        },
        {
          task: "Merge what the trackers found",
          tool: "docs",
          result: "1 findings doc, 41 sources",
          tokens: 14200,
          ms: 1800,
        },
        {
          task: "Flag the weakest sources",
          result: "6 sources marked low",
          tokens: 3100,
          ms: 0,
        },
      ],
    },
    {
      id: "search",
      parent: "research",
      name: "Web search",
      role: "Research",
      task: "Find 2025 sales figures for the twelve largest makers",
      model: "Gemini 3.8 Flash",
      maker: "google",
      tools: ["web"],
      status: "done",
      start: 2400,
      end: 14600,
      tokensIn: 21800,
      tokensOut: 2100,
      tokensCached: 4e3,
      cost: 0.02,
      tasks: [
        {
          task: "Search sales figures 2025",
          tool: "web",
          result: "48 results",
          tokens: 3200,
          ms: 1400,
        },
        {
          task: "Search unit sales by country",
          tool: "web",
          result: "31 results",
          tokens: 2900,
          ms: 1200,
        },
        {
          task: "Rank the 18 best sources",
          result: "18 sources kept",
          tokens: 4400,
          ms: 0,
        },
      ],
    },
    {
      id: "reader",
      parent: "search",
      name: "Page reader",
      role: "Research",
      task: "Read the 18 best sources in full and pull the numbers",
      model: "Gemini 3.8 Flash",
      maker: "google",
      tools: ["browse"],
      status: "done",
      start: 6100,
      end: 13200,
      tokensIn: 64200,
      tokensOut: 3300,
      tokensCached: 0,
      cost: 0.04,
      tasks: [
        {
          task: "Read 9 trade press articles",
          tool: "browse",
          result: "9 pages, 27 figures",
          tokens: 28e3,
          ms: 2200,
        },
        {
          task: "Read 9 maker press releases",
          tool: "browse",
          result: "9 pages, 19 figures",
          tokens: 31500,
          ms: 2400,
        },
      ],
    },
    {
      id: "competitors",
      parent: "research",
      name: "Competitor scan",
      role: "Research",
      task: "Compare price, range and channels across nine makers",
      model: "GPT-6 Mini",
      maker: "openai",
      tools: ["web", "browse"],
      status: "done",
      start: 3e3,
      end: 38500,
      tokensIn: 33600,
      tokensOut: 5400,
      tokensCached: 9200,
      cost: 0.05,
      tasks: [
        {
          task: "List the nine makers' ranges",
          tool: "web",
          result: "9 ranges, 112 models",
          tokens: 6200,
          ms: 2100,
        },
        {
          task: "Compare sales channels",
          tool: "browse",
          result: "D2C 41%, dealers 59%",
          tokens: 8800,
          ms: 3400,
        },
        {
          task: "Build the comparison table",
          result: "9 × 6 table",
          tokens: 5100,
          ms: 0,
        },
      ],
    },
    {
      id: "pricing",
      parent: "competitors",
      name: "Pricing scraper",
      role: "Research",
      task: "Collect list prices for 64 models from the makers' shops",
      model: "Gemini 3.8 Flash",
      maker: "google",
      tools: ["browse", "python"],
      status: "done",
      start: 5200,
      end: 21700,
      tokensIn: 41900,
      tokensOut: 2600,
      tokensCached: 0,
      cost: 0.03,
      tasks: [
        {
          task: "Open 9 online shops",
          tool: "browse",
          result: "9 shops reached",
          tokens: 9400,
          ms: 3100,
        },
        {
          task: "Read 64 product pages",
          tool: "browse",
          result: "64 prices, 3 missing",
          tokens: 26700,
          ms: 6200,
        },
        {
          task: "Convert to euros",
          tool: "python",
          result: "Median €3,290",
          tokens: 1800,
          ms: 600,
        },
      ],
    },
    {
      id: "analyst",
      parent: "orch",
      name: "Data analyst",
      role: "Analysis",
      task: "Size the market and model its growth up to 2028",
      model: "GPT-6 Sol",
      maker: "openai",
      tools: ["sql", "python", "docs"],
      status: "done",
      start: 12800,
      end: 71400,
      tokensIn: 47100,
      tokensOut: 8600,
      tokensCached: 20300,
      cost: 0.31,
      tasks: [
        {
          task: "Load the research into tables",
          tool: "sql",
          result: "4 tables, 1,284 rows",
          tokens: 5200,
          ms: 1300,
        },
        {
          task: "Fit the growth model",
          tool: "python",
          result: "CAGR 9.4% to 2028",
          tokens: 9900,
          ms: 4800,
        },
        {
          task: "Write up the method",
          tool: "docs",
          result: "1 page, 3 caveats",
          tokens: 4300,
          ms: 700,
        },
      ],
    },
    {
      id: "filings",
      parent: "analyst",
      name: "Filings reader",
      role: "Analysis",
      task: "Pull revenue and margins from seven annual reports",
      model: "Sonnet 5.5",
      maker: "anthropic",
      tools: ["filings", "python"],
      status: "done",
      start: 13500,
      end: 33e3,
      tokensIn: 88400,
      tokensOut: 4100,
      tokensCached: 12e3,
      cost: 0.19,
      tasks: [
        {
          task: "Fetch 7 annual reports",
          tool: "filings",
          result: "7 PDFs, 1,912 pages",
          tokens: 3100,
          ms: 2600,
        },
        {
          task: "Extract revenue and margins",
          tool: "python",
          result: "7 × 5 figures",
          tokens: 61e3,
          ms: 5900,
        },
        {
          task: "Check the totals add up",
          tool: "python",
          result: "All 7 reconcile",
          tokens: 4800,
          ms: 900,
        },
      ],
    },
    {
      id: "sizing",
      parent: "analyst",
      name: "Market sizing",
      role: "Analysis",
      task: "Estimate the 2025 market size for each country",
      model: "GPT-6 Mini",
      maker: "openai",
      tools: ["sql", "python"],
      status: "done",
      start: 34100,
      end: 58900,
      tokensIn: 26700,
      tokensOut: 3800,
      tokensCached: 8800,
      cost: 0.04,
      tasks: [
        {
          task: "Join sales with prices",
          tool: "sql",
          result: "14 countries",
          tokens: 4100,
          ms: 1100,
        },
        {
          task: "Estimate the missing countries",
          tool: "python",
          result: "3 estimated",
          tokens: 6600,
          ms: 3900,
        },
        {
          task: "Sum the market",
          tool: "python",
          result: "€11.8B in 2025",
          tokens: 2900,
          ms: 400,
        },
      ],
    },
    {
      id: "charts",
      parent: "analyst",
      name: "Chart builder",
      role: "Analysis",
      task: "Draw the six charts for the report",
      model: "Sonnet 5.5",
      maker: "anthropic",
      tools: ["charts", "python"],
      status: "done",
      start: 59400,
      end: 70200,
      tokensIn: 14300,
      tokensOut: 5200,
      tokensCached: 6100,
      cost: 0.08,
      tasks: [
        {
          task: "Market size by country",
          tool: "charts",
          result: "Bar chart",
          tokens: 3600,
          ms: 1200,
        },
        {
          task: "Growth to 2028",
          tool: "charts",
          result: "Line chart",
          tokens: 3100,
          ms: 1100,
        },
        {
          task: "Price bands",
          tool: "charts",
          result: "4 more charts",
          tokens: 7400,
          ms: 2600,
        },
      ],
    },
    {
      id: "writer",
      parent: "orch",
      name: "Writer",
      role: "Writing",
      task: "Draft the report from the findings and the charts",
      model: "Opus 5.5",
      maker: "anthropic",
      tools: ["docs", "handoff", "cite"],
      status: "waiting",
      start: 44e3,
      tokensIn: 29800,
      tokensOut: 3900,
      tokensCached: 15600,
      cost: 0.34,
      ask: "Quote two paywalled analyst reports in section 3? Both are licensed for internal use only.",
      tasks: [
        {
          task: "Read the findings doc",
          tool: "docs",
          result: "41 sources, 6 low",
          tokens: 16400,
          ms: 900,
        },
        {
          task: "Agree the outline",
          tool: "handoff",
          result: "6 sections approved",
          tokens: 2800,
          ms: 300,
        },
      ],
    },
    {
      id: "outline",
      parent: "writer",
      name: "Outline",
      role: "Writing",
      task: "Outline six sections and the executive summary",
      model: "Sonnet 5.5",
      maker: "anthropic",
      tools: ["docs"],
      status: "done",
      start: 44600,
      end: 52300,
      tokensIn: 12100,
      tokensOut: 2400,
      tokensCached: 6e3,
      cost: 0.05,
      tasks: [
        {
          task: "Draft the outline",
          tool: "docs",
          result: "6 sections, 22 points",
          tokens: 5900,
          ms: 1200,
        },
        {
          task: "Write the summary bullets",
          tool: "docs",
          result: "5 bullets",
          tokens: 3100,
          ms: 700,
        },
      ],
    },
    {
      id: "drafter",
      parent: "writer",
      name: "Section drafter",
      role: "Writing",
      task: "Write sections 1–6 with a citation for every number",
      model: "Sonnet 5.5",
      maker: "anthropic",
      tools: ["docs", "cite"],
      status: "queued",
    },
    {
      id: "checker",
      parent: "orch",
      name: "Fact-checker",
      role: "Review",
      task: "Check every number and quote in the findings",
      model: "Sonnet 5.5",
      maker: "anthropic",
      tools: ["docs", "handoff", "cite"],
      status: "running",
      start: 72e3,
      tokensIn: 18200,
      tokensOut: 1900,
      tokensCached: 9700,
      cost: 0.09,
      rate: {
        tokens: 60,
        cost: 4e-4,
      },
      tasks: [
        {
          task: "List the claims to check",
          tool: "docs",
          result: "58 claims",
          tokens: 6100,
          ms: 700,
        },
        {
          task: "Split them into batches",
          result: "1 batch of 58",
          tokens: 1400,
          ms: 0,
        },
        {
          task: "Wait for the claim checks",
          tool: "handoff",
          result: "",
          tokens: 300,
          ms: 0,
          status: "running",
        },
      ],
    },
    {
      id: "claims",
      parent: "checker",
      name: "Claim check",
      role: "Review",
      task: "Check 58 claims against their sources",
      model: "GPT-6 Mini",
      maker: "openai",
      tools: ["web", "filings"],
      status: "failed",
      start: 73100,
      end: 81600,
      tokensIn: 22400,
      tokensOut: 2600,
      tokensCached: 0,
      cost: 0.03,
      error: "Rate limited by the Filings API after 41 of 58 claims (HTTP 429)",
      tasks: [
        {
          task: "Check claims 1–20",
          tool: "web",
          result: "20 confirmed",
          tokens: 7800,
          ms: 2100,
        },
        {
          task: "Check claims 21–41",
          tool: "filings",
          result: "19 confirmed, 2 off",
          tokens: 8900,
          ms: 2600,
        },
        {
          task: "Check claims 42–58",
          tool: "filings",
          result: "HTTP 429",
          tokens: 1200,
          ms: 900,
          status: "failed",
        },
      ],
    },
    {
      id: "retry",
      parent: "checker",
      name: "Claim check · retry",
      role: "Review",
      task: "Check the 17 claims that are left, with backoff",
      model: "GPT-6 Mini",
      maker: "openai",
      tools: ["web", "filings", "cite"],
      status: "running",
      retryOf: "claims",
      start: 83e3,
      tokensIn: 6900,
      tokensOut: 800,
      tokensCached: 4100,
      cost: 0.01,
      rate: {
        tokens: 140,
        cost: 2e-4,
      },
      tasks: [
        {
          task: "Check claims 42–50",
          tool: "filings",
          result: "9 confirmed",
          tokens: 3900,
          ms: 3200,
        },
        {
          task: "Check claims 51–58",
          tool: "filings",
          result: "",
          tokens: 1800,
          ms: 0,
          status: "running",
        },
      ],
    },
    {
      id: "reviewer",
      parent: "orch",
      name: "Reviewer",
      role: "Review",
      task: "Read the draft end to end and sign it off",
      model: "Opus 5.5",
      maker: "anthropic",
      tools: ["docs"],
      status: "queued",
    },
  ],
  sampleEvents = [
    {
      id: "e1",
      at: 0,
      agent: "orch",
      type: "start",
      text: "Run started from the brief “Q4 market report”",
    },
    {
      id: "e2",
      at: 1200,
      agent: "orch",
      type: "handoff",
      text: "Handed research to Researcher",
    },
    {
      id: "e3",
      at: 2400,
      agent: "research",
      type: "handoff",
      text: "Started Web search and Competitor scan",
    },
    {
      id: "e4",
      at: 5200,
      agent: "competitors",
      type: "handoff",
      text: "Started Pricing scraper for 64 models",
    },
    {
      id: "e5",
      at: 6100,
      agent: "search",
      type: "handoff",
      text: "Started Page reader on 18 sources",
    },
    {
      id: "e6",
      at: 12800,
      agent: "orch",
      type: "handoff",
      text: "Handed the numbers to Data analyst",
    },
    {
      id: "e7",
      at: 13500,
      agent: "filings",
      type: "tool",
      text: "Filings API · fetched 7 annual reports",
    },
    {
      id: "e8",
      at: 21700,
      agent: "pricing",
      type: "done",
      text: "64 prices collected, 3 missing",
    },
    {
      id: "e9",
      at: 33e3,
      agent: "filings",
      type: "done",
      text: "Revenue and margins for 7 makers",
    },
    {
      id: "e10",
      at: 41800,
      agent: "research",
      type: "done",
      text: "Findings doc ready – 41 sources",
    },
    {
      id: "e11",
      at: 44e3,
      agent: "orch",
      type: "handoff",
      text: "Handed the findings to Writer",
    },
    {
      id: "e12",
      at: 52300,
      agent: "outline",
      type: "done",
      text: "Outline with 6 sections",
    },
    {
      id: "e13",
      at: 58900,
      agent: "sizing",
      type: "done",
      text: "Market size €11.8B in 2025",
    },
    {
      id: "e14",
      at: 61400,
      agent: "writer",
      type: "approval",
      text: "Asks to quote two paywalled reports",
    },
    {
      id: "e15",
      at: 70200,
      agent: "charts",
      type: "done",
      text: "6 charts drawn",
    },
    {
      id: "e16",
      at: 72e3,
      agent: "orch",
      type: "handoff",
      text: "Handed 58 claims to Fact-checker",
    },
    {
      id: "e17",
      at: 78300,
      agent: "claims",
      type: "tool",
      text: "Filings API · 2 claims are off by more than 5%",
    },
    {
      id: "e18",
      at: 81600,
      agent: "claims",
      type: "error",
      text: "HTTP 429 – rate limited after 41 of 58 claims",
    },
    {
      id: "e19",
      at: 83e3,
      agent: "checker",
      type: "retry",
      text: "Retrying the 17 claims that are left, with backoff",
    },
    {
      id: "e20",
      at: 90100,
      agent: "retry",
      type: "tool",
      text: "Filings API · claims 42–50 confirmed",
    },
    {
      id: "e21",
      at: 99e3,
      agent: "retry",
      type: "tool",
      text: "Filings API · claims 51–54 confirmed",
    },
    {
      id: "e22",
      at: 106e3,
      agent: "orch",
      type: "tool",
      text: "Slack · posted progress to #market-research",
    },
    {
      id: "e23",
      at: 114e3,
      agent: "retry",
      type: "tool",
      text: "Filings API · claims 55–58 confirmed",
    },
  ],
  L = 240,
  R = 110,
  Ce = 26,
  we = 28,
  Te = 20,
  Ee = 150,
  De = 10,
  z = (e, t, n) => Math.min(n, Math.max(t, e)),
  Oe = (e) => {
    let t = new Map(),
      n = [],
      r = (t) => e.filter((e) => e.parent === t),
      i = e.find((t) => !t.parent || !e.some((e) => e.id === t.parent));
    if (!i)
      return {
        pos: t,
        links: n,
        w: 0,
        h: 0,
      };
    let a = (e) => Math.max(0, ...r(e).map((e) => a(e.id) + 1)),
      o = r(i.id),
      s = 0,
      c = R,
      l = (e, i, a, o) => {
        t.set(e.id, {
          x: i,
          y: a,
          depth: o,
        });
        let s = a;
        for (let t of r(e.id)) {
          s += Ee;
          let r = i + we,
            c = i + 18,
            u = a + R,
            d = s + 24;
          (n.push({
            id: `${e.id}>${t.id}`,
            from: e.id,
            to: t.id,
            d: `M${c} ${u}V${d - De}Q${c} ${d} ${c + De} ${d}H${r}`,
            dot: [c, u],
          }),
            (s = l(t, r, s, o + 1)));
        }
        return s;
      };
    for (let e of o) {
      let t = l(e, s, 182, 1);
      ((c = Math.max(c, t + R)), (s += L + we * a(e.id) + Te));
    }
    let u = Math.max(L, s - Te),
      d = Math.round((u - L) / 2);
    t.set(i.id, {
      x: d,
      y: 0,
      depth: 0,
    });
    let f = d + L / 2,
      p = R;
    for (let e of o) {
      let r = t.get(e.id),
        a = r.x + L / 2,
        o = a - f,
        s = Math.sign(o),
        c = Math.min(De, Math.abs(o) / 2, (r.y - 131) / 2),
        l = Math.min(De, Math.abs(o) / 2 - c, 21 / 2),
        u =
          Math.abs(o) < 12
            ? `M${f} ${p}V${r.y}`
            : `M${f} ${p}V${131 - l}Q${f} 131 ${f + s * l} 131H${a - s * c}Q${a} 131 ${a} ${131 + c}V${r.y}`;
      n.push({
        id: `${i.id}>${e.id}`,
        from: i.id,
        to: e.id,
        d: u,
        dot: [f, p],
      });
    }
    return {
      pos: t,
      links: n,
      w: u,
      h: c,
    };
  },
  B = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }),
  V = (e) => {
    let t = Number.isFinite(e) ? Math.max(0, e) : 0;
    return t >= 999950
      ? `${(t / 1e6).toFixed(1)}M`
      : t >= 1e3
        ? `${(t / 1e3).toFixed(1)}K`
        : `${Math.round(t)}`;
  },
  H = (e) =>
    Number.isFinite(e)
      ? e > 0 && e < 0.005
        ? "<$0.01"
        : `$${e < 100 ? e.toFixed(2) : B.format(Math.round(e))}`
      : "–",
  ke = (e) => {
    if (!Number.isFinite(e) || e < 0) return "–";
    if (e < 1e3) return `${Math.round(e)}ms`;
    if (e < 1e4) return `${(e / 1e3).toFixed(1)}s`;
    let t = Math.round(e / 1e3);
    if (t < 60) return `${t}s`;
    let n = Math.floor(t / 60);
    if (n < 60) return `${n}m ${String(t % 60).padStart(2, "0")}s`;
    let r = Math.floor(n / 60);
    return r < 24
      ? `${r}h ${String(n % 60).padStart(2, "0")}m`
      : `${Math.floor(r / 24)}d ${r % 24}h`;
  },
  Ae = (e) => {
    let t = Math.max(0, Math.floor(e / 1e3)),
      n = Math.floor(t / 3600),
      r = String(Math.floor((t % 3600) / 60)).padStart(2, "0"),
      i = String(t % 60).padStart(2, "0");
    return n ? `${n}:${r}:${i}` : `${r}:${i}`;
  },
  je = (e) => Array.from(e.trim())[0]?.toUpperCase() ?? "",
  U = () =>
    typeof window < "u" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  Me = (e, t, n) => {
    let r = e.status === "running" && e.rate ? Math.max(0, t - n) / 1e3 : 0,
      i = r * (e.rate?.tokens ?? 0);
    return {
      tokensIn: (e.tokensIn ?? 0) + Math.round(i * 0.78),
      tokensOut: (e.tokensOut ?? 0) + Math.round(i * 0.22),
      tokensCached: e.tokensCached ?? 0,
      cost: (e.cost ?? 0) + r * (e.rate?.cost ?? 0),
      ms:
        e.start === undefined ? undefined : Math.max(0, (e.end ?? t) - e.start),
      counted:
        e.tokensIn !== undefined ||
        e.tokensOut !== undefined ||
        !!e.rate?.tokens,
      priced: e.cost !== undefined || !!e.rate?.cost,
    };
  },
  Ne = (e) => e === "running" || e === "waiting",
  W = {
    queued: "Queued",
    running: "Running",
    waiting: "Needs you",
    done: "Done",
    failed: "Failed",
    stopped: "Stopped",
  },
  Pe = (e, t, n) => {
    if (e.start === undefined) return [];
    let r = {
        id: `${e.id}:run`,
        agent: e.id,
        name: e.name,
        kind: "agent",
        start: e.start,
        end: Ne(e.status) ? undefined : e.end,
        status:
          e.status === "failed"
            ? "failed"
            : e.status === "running"
              ? "running"
              : e.status === "waiting"
                ? "waiting"
                : "done",
        detail: e.model,
      },
      i = e.tasks ?? [],
      a = [];
    for (let e of i) {
      let t = e.status === "running";
      (a.push({
        kind: "llm",
        ms: 300 + e.tokens * 0.12,
        row: e,
        open: t && !e.tool,
      }),
        e.tool &&
          a.push({
            kind: "tool",
            ms: e.ms || 200,
            row: e,
            open: t,
          }));
    }
    let o = a.filter((e) => !e.open),
      s = o.reduce((e, t) => e + t.ms + 80, 200),
      c =
        (e.end ?? Math.max(e.start + 1e3, n)) -
        e.start -
        (a.some((e) => e.open) ? 1200 : 300),
      l = s > c ? Math.max(0.05, c / s) : 1,
      u = o.reduce((e, t) => e + (t.kind === "llm" ? t.ms : 0), 0),
      d = s < c && u ? 1 + (c - s) / u : 1,
      f = e.start + 200 * l,
      p = [r];
    return (
      a.forEach((r, i) => {
        let a =
            r.kind === "llm"
              ? e.model
              : (t.find((e) => e.id === r.row.tool)?.label ??
                r.row.tool ??
                "Tool"),
          o = r.row.status === "failed" && r.kind === "tool";
        if (r.open) {
          p.push({
            id: `${e.id}:${i}`,
            agent: e.id,
            name: a,
            kind: r.kind,
            start: Math.min(f, n - 600),
            status: Ne(e.status)
              ? "running"
              : e.status === "failed"
                ? "failed"
                : "done",
            end: Ne(e.status) ? undefined : e.end,
            detail: r.row.task,
          });
          return;
        }
        let s = r.ms * l * (r.kind === "llm" ? d : 1);
        (p.push({
          id: `${e.id}:${i}`,
          agent: e.id,
          name: a,
          kind: r.kind,
          start: f,
          end: f + s,
          status: o ? "failed" : "done",
          detail:
            r.kind === "llm"
              ? `${V(r.row.tokens)} ${Math.round(r.row.tokens) === 1 ? "token" : "tokens"}`
              : r.row.task,
        }),
          (f += s + 80 * l));
      }),
      p
    );
  },
  G = (e, t) => {
    if (e.context) return e.context;
    let n = (e.tasks ?? []).filter((e) => e.result),
      r = (e.tools ?? [])
        .map((e) => t.find((t) => t.id === e))
        .filter((e) => !!e),
      i = [
        {
          id: "system",
          label: "System prompt",
          kind: "system",
          tokens: 2400,
          detail: "Role, rules and output format",
        },
        {
          id: "tools",
          label: "Tools",
          kind: "tools",
          tokens: 900 + r.length * 640,
          detail: `${r.length} tools`,
          items: r.map((e) => ({
            label: e.label,
            icon: <Icon icon={e.icon} size={12} />,
          })),
        },
        {
          id: "brief",
          label: e.parent ? "Handoff brief" : "Brief",
          kind: "memory",
          tokens: e.parent ? 1900 : 3200,
          detail: e.task,
        },
      ],
      a = [
        ...n.map((e, t) => ({
          id: `r${t}`,
          label: e.result,
          kind: "result",
          tokens: e.tokens,
          detail: e.task,
        })),
        {
          id: "chat",
          label: "Conversation",
          kind: "chat",
          tokens: Math.max(1200, Math.round((e.tokensIn ?? 0) * 0.2)),
          detail: "Its turns so far",
        },
      ],
      o = i.reduce((e, t) => e + t.tokens, 0),
      s = Math.min(
        120320,
        Math.max(o + 4e3, Math.round((e.tokensIn ?? 0) * 0.85)),
      ),
      c = a.reduce((e, t) => e + t.tokens, 0),
      l = Math.max(0, s - o) / Math.max(1, c),
      u = a.map((e) => ({
        ...e,
        tokens: Math.max(300, Math.round(e.tokens * l)),
      })),
      d = o + u.reduce((e, t) => e + t.tokens, 0) - 122880;
    if (d > 0) {
      let e = 1 - d / u.reduce((e, t) => e + t.tokens, 0);
      u.forEach((t) => (t.tokens = Math.max(1, Math.floor(t.tokens * e))));
    }
    return {
      limit: 128e3,
      blocks: [...i, ...u],
    };
  },
  Fe = () => <Spinner className="ui-ao-spin" />,
  K = ({ status: e }) =>
    e === "running" ? (
      <Fe />
    ) : e === "done" ? (
      <Icon icon={Tick02Icon} size={11} stroke={2.4} />
    ) : e === "failed" ? (
      <Icon icon={Alert02Icon} size={11} stroke={2.2} />
    ) : e === "waiting" ? (
      <Icon icon={Clock01Icon} size={11} stroke={2.2} />
    ) : e === "stopped" ? (
      <svg
        width="11"
        height="11"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="6"
          y="6"
          width="12"
          height="12"
          rx="2.5"
          stroke="currentColor"
          strokeWidth="2.4"
        />
      </svg>
    ) : (
      <svg
        width="11"
        height="11"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="12"
          cy="12"
          r="8"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeDasharray="3 3.3"
        />
      </svg>
    ),
  CQ = ({ status: e }) => (
    <span className="ui-ao-chip" data-status={e}>
      <K status={e} />
      {W[e]}
    </span>
  ),
  Ie = ({ value: e }) => {
    let t = 2 * Math.PI * 2;
    return (
      <svg
        className="ui-ao-progress"
        width="14"
        height="14"
        viewBox="0 0 14 14"
        aria-hidden="true"
      >
        <circle
          cx="7"
          cy="7"
          r="6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <circle
          cx="7"
          cy="7"
          r={2}
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeDasharray={`${t * z(e, 0, 1)} ${t}`}
          transform="rotate(-90 7 7)"
        />
      </svg>
    );
  };
function J({ agent: e }) {
  let t = "ui-ao-g" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return e.mark ? (
    <>{e.mark}</>
  ) : e.maker === "anthropic" ? (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <g stroke="#D97757" strokeWidth="1.9" strokeLinecap="round">
        {Array.from(
          {
            length: 8,
          },
          (e, t) => {
            let n = (t * Math.PI) / 4 + 0.2,
              r = t % 2 ? 5.6 : 6.6;
            return (
              <path
                key={t}
                d={`M${8 + Math.cos(n) * 1.6} ${8 + Math.sin(n) * 1.6}L${8 + Math.cos(n) * r} ${8 + Math.sin(n) * r}`}
              />
            );
          },
        )}
      </g>
    </svg>
  ) : e.maker === "openai" ? (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="ui-ao-mark-ink"
    >
      {[0, 60, 120, 180, 240, 300].map((e) => (
        <rect
          key={e}
          x="6.1"
          y="1.7"
          width="3.8"
          height="7.2"
          rx="1.9"
          stroke="currentColor"
          strokeWidth="1.15"
          transform={`rotate(${e} 8 8)`}
        />
      ))}
    </svg>
  ) : e.maker === "google" ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient
          id={t}
          x1="0"
          y1="24"
          x2="24"
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#1C7DFF" />
          <stop offset="0.52" stopColor="#1C69FF" />
          <stop offset="1" stopColor="#B04DFF" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${t})`}
        d="M12 0q0 2.49.96 4.68.93 2.19 2.55 3.81a12.3 12.3 0 0 0 3.81 2.58Q21.51 12 24 12q-2.49 0-4.68.96-2.19.93-3.81 2.55t-2.55 3.81Q12 21.51 12 24q0-2.49-.93-4.68a12.3 12.3 0 0 0-2.58-3.81 12.3 12.3 0 0 0-3.81-2.55Q2.49 12 0 12q2.49 0 4.68-.93a12.3 12.3 0 0 0 3.81-2.58 12.3 12.3 0 0 0 2.58-3.81Q12 2.49 12 0"
      />
    </svg>
  ) : (
    <span className="ui-ao-mark-text">{je(e.name) || "A"}</span>
  );
}
let Le = (e) => {
    if (e.key !== "Tab") return;
    let t = [
      ...e.currentTarget.querySelectorAll(
        'button:not(:disabled), input, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((e) => e.offsetParent !== null);
    if (!t.length) return;
    let n = t[0],
      r = t[t.length - 1];
    e.shiftKey &&
    (document.activeElement === n || document.activeElement === e.currentTarget)
      ? (e.preventDefault(), r.focus())
      : !e.shiftKey &&
        document.activeElement === r &&
        (e.preventDefault(), n.focus());
  },
  Re = (e) =>
    e instanceof HTMLElement &&
    !!e.closest("input, textarea, select, [contenteditable], .ui-as-popover"),
  ze = (e, t) => {
    let n = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!n && e.key !== "Home" && e.key !== "End") return false;
    let r = [...e.currentTarget.querySelectorAll(t)],
      i = r.indexOf(document.activeElement),
      a =
        e.key === "Home"
          ? r[0]
          : e.key === "End"
            ? r[r.length - 1]
            : r[z(i + n, 0, r.length - 1)];
    return a ? (e.preventDefault(), a.focus(), true) : false;
  };
function AgentOrchestrationScreen({
  workspace: e = "Northwind",
  project: t = "Market research",
  runId: n = "run_8f3a2c",
  agents: r = sampleAgents,
  tools: i = sampleTools,
  spans: a,
  events: o = sampleEvents,
  elapsed: s = sampleElapsed,
  live: c = true,
  defaultTab: u = "Trace",
  onSelect: d,
  onResolve: f,
  onRunControl: m,
  labels: h = {},
  loading: g = false,
  empty: ee = false,
  ...b
}) {
  let x = ee && !g,
    [te, S] = useState(false),
    C = x && !te,
    [w, T] = useState(() => (C ? [] : r)),
    [E, D] = useState(() => (C ? 0 : s)),
    [O, k] = useState(c ? "running" : "paused"),
    [A, ne] = useState([]),
    [j, M] = useState({
      x: 80,
      y: 80,
      k: 1,
    }),
    re = useRef(j);
  re.current = j;
  let [N, ie] = useState({
      w: 0,
      h: 0,
      root: 0,
    }),
    [P, le] = useState(false),
    [de, fe] = useState(false),
    [pe, me] = useState(false),
    [he, ge] = useState(null),
    [R, we] = useState(null),
    [Te, Ee] = useState(256),
    [De, B] = useState(false),
    [V, H] = useState(false),
    [ke, Ae] = useState(u),
    [je, U] = useToast(),
    W = useRef(null),
    G = useRef(null),
    Fe = useRef(null),
    K = useRef(null),
    q = useRef(new Map()),
    Ie = useRef(false),
    J = useRef(""),
    Le = useRef(false),
    ze = useRef(false),
    Be = useRef(null),
    Ue = useRef(null),
    We = useRef(false),
    [Ge, Je] = useState(x);
  (Ge !== x &&
    (Je(x),
    S(false),
    T(x ? [] : r),
    ne([]),
    D(x ? 0 : s),
    k(c ? "running" : "paused"),
    we(null),
    ge(null)),
    useEffect(() => {
      if (O !== "running" || g || C) return;
      let e = window.setInterval(() => D((e) => e + 1e3), 1e3);
      return () => window.clearInterval(e);
    }, [O, g, C]));
  let Ye = useRef(g);
  useEffect(() => {
    (Ye.current && !g && (T(C ? [] : r), ne([]), D(C ? 0 : s)),
      (Ye.current = g));
  }, [g, r, s, C]);
  let Xe = g && !w.length ? sampleAgents : w,
    { pos: Qe, links: $e, w: et, h: nt } = useMemo(() => Oe(Xe), [Xe]),
    Y = useMemo(() => new Map(w.map((e) => [e.id, e])), [w]),
    X = (e) => w.filter((t) => t.parent === e),
    rt = (e) => [Y.get(e), ...X(e).flatMap((e) => rt(e.id))].filter(Boolean),
    Z = useMemo(() => new Map(w.map((e) => [e.id, Me(e, E, s)])), [w, E, s]),
    it = (e) => rt(e).reduce((e, t) => e + (Z.get(t.id)?.cost ?? 0), 0),
    at = useMemo(
      () => (C ? [] : (a ?? w.flatMap((e) => Pe(e, i, s)))),
      [C, a, w, i, s],
    ),
    ot = useMemo(
      () =>
        [...(C ? [] : o), ...A]
          .filter((e) => e.at <= E)
          .sort((e, t) => t.at - e.at),
      [C, o, A, E],
    ),
    Q = useMemo(() => {
      let e = [],
        t = new Set(Xe.map((e) => e.id)),
        n = (t) => {
          (e.push(t), Xe.filter((e) => e.parent === t.id).forEach(n));
        };
      return (Xe.filter((e) => !e.parent || !t.has(e.parent)).forEach(n), e);
    }, [Xe]),
    st = w.filter((e) => e.status === "done").length,
    ct = useMemo(() => {
      let e = 0,
        t = 0,
        n = 0,
        r = 0;
      return (
        Z.forEach((i) => {
          ((e += i.tokensIn),
            (t += i.tokensOut),
            (n += i.tokensCached),
            (r += i.cost));
        }),
        {
          tIn: e,
          tOut: t,
          tCached: n,
          cost: r,
        }
      );
    }, [Z]);
  useLayoutEffect(() => {
    let e = W.current,
      t = G.current;
    if (!e || !t) return;
    let n = () => {
      let n = e.offsetWidth < 640;
      (n !== Le.current &&
        ((Le.current = n), le(n), n && Ee((e) => Math.min(e, 232))),
        ie({
          w: t.offsetWidth,
          h: t.offsetHeight,
          root: e.offsetHeight,
        }));
    };
    n();
    let r = new ResizeObserver(n);
    return (r.observe(e), r.observe(t), () => r.disconnect());
  }, []);
  let lt = () => {
      let e = G.current;
      return (e && e.getBoundingClientRect().width / e.offsetWidth) || 1;
    },
    ut = (e, t) => {
      let n = G.current?.getBoundingClientRect(),
        r = lt();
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
    dt = (e) =>
      requestAnimationFrame(() =>
        W.current?.querySelector(`[data-agent="${e}"]`)?.focus({
          preventScroll: true,
        }),
      ),
    ft = (e = false, t = !!R) => {
      let n = G.current?.offsetWidth ?? N.w,
        r = G.current?.offsetHeight ?? N.h;
      if (!n || !r || !et) return;
      let i = !P && t ? 408 : 16,
        a = Math.max(80, n - 16 - i - 32),
        o = Math.max(80, r - 64 - 64),
        s = et,
        c = nt + Ce,
        l = z(Math.min(a / s, o / c), e ? (P ? 0.6 : 0.7) : P ? 0.4 : 0.25, 1),
        u = s * l > a,
        d = c * l > o;
      M({
        x: u ? 32 + a / 2 - (s / 2) * l : 32 + (a - s * l) / 2,
        y: (d ? 64 : 64 + (o - c * l) / 2) + Ce * l,
        k: l,
      });
    };
  useLayoutEffect(() => {
    if (!N.w || !et) return;
    let e = `${et}x${nt}`;
    J.current !== e && ((J.current = e), ft(true));
  });
  let mt = (e, t) =>
      M((n) => {
        let r = z(n.k * t, 0.25, 2);
        return {
          k: r,
          x: e.x - (e.x - n.x) * (r / n.k),
          y: e.y - (e.y - n.y) * (r / n.k),
        };
      }),
    _t = (e) =>
      mt(
        {
          x: N.w / 2,
          y: N.h / 2,
        },
        e,
      );
  useEffect(() => {
    let e = G.current;
    if (!e) return;
    let t = (t) => {
        if (t.ctrlKey || t.metaKey) {
          t.preventDefault();
          let n = e.getBoundingClientRect(),
            r = n.width / e.offsetWidth || 1;
          mt(
            {
              x: (t.clientX - n.left) / r,
              y: (t.clientY - n.top) / r,
            },
            Math.exp(-t.deltaY * 0.01),
          );
          return;
        }
        let n = document.scrollingElement;
        (!Ie.current && n && n.scrollHeight > n.clientHeight + 1) ||
          (t.preventDefault(),
          M((e) => ({
            ...e,
            x: e.x - t.deltaX,
            y: e.y - t.deltaY,
          })));
      },
      n = () => (Ie.current = false);
    return (
      e.addEventListener("wheel", t, {
        passive: false,
      }),
      e.addEventListener("pointerleave", n),
      () => {
        (e.removeEventListener("wheel", t),
          e.removeEventListener("pointerleave", n));
      }
    );
  }, []);
  let vt = (e, t = !!R, n = false) => {
      let r = Qe.get(e);
      if (!r) return;
      let i = re.current,
        a = r.x * i.k + i.x,
        o = (r.y - Ce) * i.k + i.y,
        s = N.w - (!P && t ? 416 : 20),
        c = i.x,
        l = i.y;
      (a < 20 ? (c += 20 - a) : a + L * i.k > s && (c -= a + L * i.k - s),
        o < 60
          ? (l += 60 - o)
          : o + 136 * i.k > N.h - 64 && (l -= o + 136 * i.k - (N.h - 64)),
        (c !== i.x || l !== i.y) &&
          (n && (me(true), window.setTimeout(() => me(false), 650)),
          M({
            ...i,
            x: c,
            y: l,
          })));
    },
    yt = (e, t = false) => {
      let n = document.activeElement;
      (n instanceof HTMLElement &&
        n !== document.body &&
        !Fe.current?.contains(n) &&
        (Be.current = n),
        we(e),
        ge(e),
        (ze.current = t || P),
        d?.(Y.get(e) ?? null),
        vt(e, true, true));
    },
    bt = () => {
      let e = R,
        t = !!Fe.current?.contains(document.activeElement),
        n = Be.current;
      ((Be.current = null),
        we(null),
        d?.(null),
        e &&
          (t || P) &&
          (n?.isConnected && !n.closest("[data-agent]")
            ? requestAnimationFrame(() =>
                n.focus({
                  preventScroll: true,
                }),
              )
            : dt(e)));
    };
  (useEffect(() => {
    (R &&
      ze.current &&
      Fe.current?.focus({
        preventScroll: true,
      }),
      (ze.current = false));
  }, [R]),
    useEffect(() => {
      let e = (e) => {
        e.key !== "Escape" ||
          e.defaultPrevented ||
          document.querySelector(".ui-as-cmd, .ui-as-popover") ||
          (R && (e.preventDefault(), bt()));
      };
      return (
        document.addEventListener("keydown", e),
        () => document.removeEventListener("keydown", e)
      );
    }),
    useEffect(() => {
      (We.current && Ue.current?.querySelector("button")?.focus(),
        (We.current = false));
    }, [O]));
  let xt = (e) => {
      ((We.current = !!Ue.current?.contains(document.activeElement)),
        m?.(e),
        e === "start"
          ? (S(true), T(r), ne([]), D(s), k("running"), U(`Run started – ${n}`))
          : e === "pause"
            ? (k("paused"),
              U("Run paused – agents finish their current call, then wait"))
            : e === "resume"
              ? (k("running"), U("Run resumed"))
              : e === "stop"
                ? (k("stopped"),
                  T((e) =>
                    e.map((e) =>
                      Ne(e.status)
                        ? {
                            ...e,
                            status: "stopped",
                            end: E,
                          }
                        : e.status === "queued"
                          ? {
                              ...e,
                              status: "stopped",
                            }
                          : e,
                    ),
                  ),
                  ne((e) => [
                    ...e,
                    {
                      id: `x${Date.now()}`,
                      at: E,
                      agent: Q[0]?.id ?? "",
                      type: "error",
                      text: "Run stopped by you",
                    },
                  ]),
                  U("Run stopped"))
                : (T(r), ne([]), D(s), k("running"), U(`Run again – ${n}`)));
    },
    St = (e, t) => {
      (f?.(e, t),
        T((n) =>
          n.map((n) =>
            n.id === e.id
              ? t === "approve"
                ? {
                    ...n,
                    status: "running",
                    ask: undefined,
                    rate: n.rate ?? {
                      tokens: 80,
                      cost: 0.0012,
                    },
                  }
                : {
                    ...n,
                    status: "stopped",
                    end: E,
                    ask: undefined,
                  }
              : n,
          ),
        ),
        ne((n) => [
          ...n,
          {
            id: `x${Date.now()}`,
            at: E,
            agent: e.id,
            type: "approval",
            text:
              t === "approve"
                ? "Approved by you – both reports may be quoted"
                : "Rejected by you – the branch stops",
          },
        ]),
        U(t === "approve" ? `${e.name} goes on` : `${e.name} stopped`));
    },
    Ct = (e) => {
      Ie.current = true;
      let t = e.target;
      if (t.closest("button, input, textarea")) return;
      let n = ut(e.clientX, e.clientY);
      if (
        (q.current.set(e.pointerId, n),
        e.currentTarget.setPointerCapture(e.pointerId),
        q.current.size === 2)
      ) {
        let [e, t] = [...q.current.values()];
        K.current = {
          type: "pinch",
          d: Math.hypot(e.x - t.x, e.y - t.y) || 1,
          mx: (e.x + t.x) / 2,
          my: (e.y + t.y) / 2,
          view: re.current,
        };
        return;
      }
      if (e.button !== 0 && e.button !== 1) return;
      let r = t.closest("[data-agent]")?.dataset.agent;
      K.current = {
        type: "pan",
        sx: e.clientX,
        sy: e.clientY,
        view: re.current,
        moved: false,
        card: r,
      };
    },
    wt = (e) => {
      q.current.has(e.pointerId) &&
        q.current.set(e.pointerId, ut(e.clientX, e.clientY));
      let t = K.current;
      if (!t) return;
      if (t.type === "pinch") {
        let [e, n] = [...q.current.values()];
        if (!e || !n) return;
        let r = z((t.view.k * Math.hypot(e.x - n.x, e.y - n.y)) / t.d, 0.25, 2),
          i = (e.x + n.x) / 2,
          a = (e.y + n.y) / 2;
        M({
          k: r,
          x: i - (t.mx - t.view.x) * (r / t.view.k),
          y: a - (t.my - t.view.y) * (r / t.view.k),
        });
        return;
      }
      let n = lt(),
        r = (e.clientX - t.sx) / n,
        i = (e.clientY - t.sy) / n;
      (!t.moved && Math.hypot(r, i) < 4) ||
        ((t.moved = true),
        fe(true),
        M({
          ...t.view,
          x: t.view.x + r,
          y: t.view.y + i,
        }));
    },
    Tt = (e) => {
      q.current.delete(e.pointerId);
      let t = K.current;
      if (((K.current = null), fe(false), t?.type === "pinch")) {
        let e = [...q.current.entries()][0];
        e && q.current.delete(e[0]);
        return;
      }
      t &&
        !t.moved &&
        e.type !== "pointercancel" &&
        (t.card ? yt(t.card) : R && bt());
    },
    Et = he && Y.has(he) ? he : Q[0]?.id,
    Dt = (e, t) => {
      if (t === "Home") return Q[0]?.id;
      if (t === "End") return Q[Q.length - 1]?.id;
      let n = Y.get(e);
      if (!n) return;
      let r = n.parent && Y.has(n.parent) ? n.parent : undefined;
      if (t === "ArrowUp") return r;
      if (t === "ArrowDown") return X(e)[0]?.id ?? Ot(e, t);
      let i = r ? X(r) : Q.filter((e) => !e.parent || !Y.has(e.parent));
      return (
        i[i.findIndex((t) => t.id === e) + (t === "ArrowLeft" ? -1 : 1)]?.id ??
        Ot(e, t)
      );
    },
    Ot = (e, t) => {
      let n = Qe.get(e);
      if (!n) return;
      let r = {
        ArrowDown: [0, 1],
        ArrowUp: [0, -1],
        ArrowRight: [1, 0],
        ArrowLeft: [-1, 0],
      }[t];
      if (!r) return;
      let i = null;
      for (let [t, a] of Qe) {
        if (t === e) continue;
        let o = a.x - n.x,
          s = a.y - n.y,
          c = o * r[0] + s * r[1],
          l = Math.abs(o * r[1] + s * r[0]);
        if (c <= 4) continue;
        let u = c + l * 2.2;
        (!i || u < i.score) &&
          (i = {
            id: t,
            score: u,
          });
      }
      return i?.id;
    },
    kt = (e, t) => {
      if (e.target !== e.currentTarget || e.altKey) return;
      let n = e.key;
      if (n === "Enter" || n === " ") (e.preventDefault(), yt(t.id, true));
      else if (n.startsWith("Arrow") || n === "Home" || n === "End") {
        e.preventDefault();
        let r = Dt(t.id, n);
        r && (ge(r), dt(r), R && yt(r));
      }
    },
    At = (e) => {
      if (
        Re(e.target) ||
        e.metaKey ||
        e.ctrlKey ||
        !G.current?.contains(e.target)
      )
        return;
      let t = e.key,
        n = {
          ArrowLeft: [1, 0],
          ArrowRight: [-1, 0],
          ArrowUp: [0, 1],
          ArrowDown: [0, -1],
        }[t];
      if (e.altKey) {
        if (!n) return;
        e.preventDefault();
        let t = e.shiftKey ? 240 : 80;
        M((e) => ({
          ...e,
          x: e.x + n[0] * t,
          y: e.y + n[1] * t,
        }));
        return;
      }
      if (t === "+" || t === "=") _t(1.2);
      else if (t === "-") _t(1 / 1.2);
      else if (t === "!" || (t === "1" && e.shiftKey)) ft();
      else return;
      e.preventDefault();
    },
    jt = () => {
      if (g) return;
      let e = Q.filter((e) => e.status === "running" || e.status === "waiting");
      if (!e.length) return U("Nothing is running");
      let t = e[(e.findIndex((e) => e.id === he) + 1) % e.length];
      (ge(t.id), vt(t.id, !!R, true), dt(t.id));
    },
    $ = R ? Y.get(R) : undefined,
    Mt = $ ? new Set(rt($.id).map((e) => e.id)) : null,
    Nt = P && !!$,
    Pt = O !== "running",
    Ft = De ? 44 : Te;
  return (
    <AppShell
      active="Orchestrations"
      nav={orchestrationNav}
      groups={orchestrationGroups}
      workspace={e}
      workspaceMeta="Team · 12 members"
      sideCards={false}
      {...b}
    >
      <div
        ref={W}
        className="ui-ao"
        data-narrow={P || undefined}
        data-resizing={V || undefined}
        data-paused={Pt || undefined}
        style={{
          "--run-h": `${Ft}px`,
        }}
        onKeyDown={At}
      >
        <div className="ui-ao__area" data-panel={($ && !P) || undefined}>
          <div className="ui-ao-top">
            <Ve project={t} run={n} state={O} idle={C} onPick={U} />
            <div
              ref={Ue}
              className="ui-ao-controls"
              role="group"
              aria-label="Run controls"
            >
              {C ? (
                <button
                  type="button"
                  className="ui-ao-btn ui-ao-btn--start"
                  aria-label={h.start ?? "Start run"}
                  title={h.start ?? "Start run"}
                  onClick={() => xt("start")}
                >
                  <Icon icon={PlayIcon} size={14} />
                  <span>{h.start ?? "Start run"}</span>
                </button>
              ) : O === "stopped" ? (
                <button
                  type="button"
                  className="ui-ao-btn ui-ao-btn--start"
                  aria-label={h.restart ?? "Run again"}
                  title={h.restart ?? "Run again"}
                  onClick={() => xt("restart")}
                >
                  <Icon icon={RepeatIcon} size={14} />
                  <span>{h.restart ?? "Run again"}</span>
                </button>
              ) : (
                <>
                  {O === "paused" ? (
                    <button
                      type="button"
                      className="ui-ao-btn ui-ao-btn--start"
                      aria-label={h.resume ?? "Resume"}
                      title={h.resume ?? "Resume"}
                      onClick={() => xt("resume")}
                    >
                      <Icon icon={PlayIcon} size={14} />
                      <span>{h.resume ?? "Resume"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ui-ao-btn"
                      aria-label={h.pause ?? "Pause run"}
                      title={h.pause ?? "Pause run"}
                      onClick={() => xt("pause")}
                    >
                      <Icon icon={PauseIcon} size={14} />
                      <span>{h.pause ?? "Pause run"}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="ui-ao-btn"
                    aria-label={h.stop ?? "Stop"}
                    title={h.stop ?? "Stop"}
                    onClick={() => xt("stop")}
                  >
                    <Icon icon={StopIcon} size={14} />
                    <span>{h.stop ?? "Stop"}</span>
                  </button>
                </>
              )}
            </div>
          </div>
          <div
            ref={G}
            className="ui-ao-vp"
            tabIndex={-1}
            role="group"
            aria-label="Agent tree"
            aria-roledescription="canvas"
            data-panning={de || undefined}
            data-follow={pe || undefined}
            style={{
              backgroundSize: `${ht(j.k)}px ${ht(j.k)}px`,
              backgroundPosition: `${j.x}px ${j.y}px`,
            }}
            onPointerDown={Ct}
            onPointerMove={wt}
            onPointerUp={Tt}
            onPointerCancel={Tt}
            onScroll={(e) => {
              ((e.currentTarget.scrollLeft = 0),
                (e.currentTarget.scrollTop = 0));
            }}
          >
            <div
              className="ui-ao-world"
              style={{
                transform: `translate(${j.x}px, ${j.y}px) scale(${j.k})`,
              }}
            >
              {g ? (
                <>
                  <CQe
                    links={$e}
                    agents={Y}
                    kept={null}
                    paused
                    part="lines"
                    still
                  />
                  <Loading label="Loading the run" className="ui-ao-cards">
                    {Q.map((e, t) => {
                      let n = Qe.get(e.id);
                      return n ? (
                        <Ke key={e.id} x={n.x} y={n.y} seed={t} />
                      ) : null;
                    })}
                  </Loading>
                  <CQe
                    links={$e}
                    agents={Y}
                    kept={null}
                    paused
                    part="dots"
                    still
                  />
                </>
              ) : (
                <>
                  <CQe
                    links={$e}
                    agents={Y}
                    kept={Mt}
                    paused={Pt}
                    part="lines"
                  />
                  <div role="tree" aria-label="Agents" className="ui-ao-cards">
                    {Q.map((e) => {
                      let t = Qe.get(e.id);
                      if (!t) return null;
                      let n = X(e.id),
                        r =
                          e.parent && Y.has(e.parent)
                            ? X(e.parent)
                            : Q.filter((e) => !e.parent || !Y.has(e.parent));
                      return (
                        <He
                          key={e.id}
                          agent={e}
                          setSize={r.length}
                          posInSet={r.indexOf(e) + 1}
                          parentOf={n.length > 0}
                          x={t.x}
                          y={t.y}
                          depth={t.depth}
                          tools={i}
                          live={Z.get(e.id)}
                          branch={n.length ? it(e.id) : undefined}
                          parent={e.parent ? Y.get(e.parent)?.name : undefined}
                          selected={R === e.id}
                          faded={!!Mt && !Mt.has(e.id)}
                          tabStop={Et === e.id}
                          onKeyDown={(t) => kt(t, e)}
                          onFocus={(t) => {
                            (ge(e.id), t && vt(e.id));
                          }}
                        />
                      );
                    })}
                  </div>
                  <CQe
                    links={$e}
                    agents={Y}
                    kept={Mt}
                    paused={Pt}
                    part="dots"
                  />
                </>
              )}
            </div>
            {!g && w.length === 0 && (
              <div className="ui-ao-empty">
                {C ? (
                  <EmptyState
                    bare
                    icon={PlayCircleIcon}
                    title="Start the run"
                    text="The orchestrator and every agent it starts show up here as the run goes."
                    action={
                      <button
                        type="button"
                        className="ui-ao-btn ui-ao-btn--start"
                        onClick={() => xt("start")}
                      >
                        <Icon icon={PlayIcon} size={14} />
                        {h.start ?? "Start run"}
                      </button>
                    }
                  />
                ) : (
                  <EmptyState
                    bare
                    title="No agents yet"
                    text="The run starts with its orchestrator – the agents it starts show up here."
                  />
                )}
              </div>
            )}
          </div>
          <Ze
            zoom={j.k}
            onLocate={jt}
            onFit={() => ft()}
            onZoom={_t}
            onZoomReset={() =>
              mt(
                {
                  x: N.w / 2,
                  y: N.h / 2,
                },
                1 / j.k,
              )
            }
          />
          {je}
        </div>
        <CTt
          height={Te}
          folded={De}
          maxHeight={Math.max(180, N.root - 220)}
          tab={ke}
          narrow={P}
          order={Q}
          agents={Y}
          lives={Z}
          spans={at}
          events={ot}
          now={E}
          paused={Pt}
          totals={ct}
          done={st}
          picked={Mt}
          openId={R}
          loading={g}
          onTab={(e) => {
            (Ae(e), B(false));
          }}
          onFold={() => B((e) => !e)}
          onResize={Ee}
          onResizing={H}
          onPick={(e) => yt(e)}
        />
        {Nt && <div className="ui-ao-scrim" aria-hidden="true" onClick={bt} />}
        {$ && (
          <CPt
            key={$.id}
            panelRef={Fe}
            agent={$}
            live={Z.get($.id)}
            branch={X($.id).length ? it($.id) : undefined}
            parent={$.parent ? Y.get($.parent) : undefined}
            kids={X($.id)}
            retry={w.find((e) => e.retryOf === $.id)}
            retryOf={$.retryOf ? Y.get($.retryOf) : undefined}
            tools={i}
            sheet={P}
            onPick={(e) => yt(e, true)}
            onResolve={(e) => St($, e)}
            onClose={bt}
          />
        )}
      </div>
    </AppShell>
  );
}
function Ve({ project: e, run: t, state: n, idle: r, onPick: i }) {
  let [a, s] = useState(e),
    c =
      (e, t, n, r) =>
      ({ open: i, toggle: a }) => (
        <button
          type="button"
          className="ui-ao-crumb"
          aria-haspopup="menu"
          aria-expanded={i}
          aria-label={n}
          title={t}
          onClick={a}
        >
          {e}
          {r}
          <Icon icon={ArrowDown01Icon} size={12} />
        </button>
      ),
    l = [
      ...[e, "Support triage", "Code review"].map((e) => ({
        label: e,
        icon: DashboardSquare02Icon,
        checked: e === a,
        onSelect: () => s(e),
      })),
      {
        label: "New project",
        icon: PlusSignIcon,
        divider: true,
        onSelect: () => i("Create a project here"),
      },
      {
        label: "Project settings",
        icon: SettingsIcon,
        onSelect: () => i("Open project settings here"),
      },
    ],
    d = r
      ? "Not started"
      : n === "running"
        ? "Live"
        : n === "paused"
          ? "Paused"
          : "Stopped",
    f = [
      {
        label: t,
        description: r ? "Not started yet" : `${d} · started 09:41`,
        icon: PlayCircleIcon,
        checked: true,
      },
      {
        label: "run_7d10e4",
        description: "Yesterday · Done in 4m 12s",
        icon: PlayCircleIcon,
        onSelect: () => i("Open run_7d10e4 here"),
      },
      {
        label: "run_6b92a1",
        description: "Nov 3 · Failed",
        icon: PlayCircleIcon,
        onSelect: () => i("Open run_6b92a1 here"),
      },
      {
        label: "Compare runs",
        icon: GitCompareIcon,
        divider: true,
        onSelect: () => i("Compare two runs here"),
      },
      {
        label: "Copy run ID",
        icon: Copy01Icon,
        onSelect: () => i(`${t} copied`),
      },
      {
        label: "Download trace",
        icon: DownloadTraceIcon,
        onSelect: () => i("trace.json downloaded"),
      },
    ];
  return (
    <nav className="ui-ao-path" aria-label="Run path">
      <ShellMenu
        items={l}
        trigger={c(
          <span className="ui-ao-crumb__text" dir="auto">
            {a}
          </span>,
          a,
          `Project ${a}`,
        )}
      />
      <i aria-hidden="true">/</i>
      <ShellMenu
        items={f}
        trigger={c(
          <span className="ui-ao-crumb__text ui-ao-crumb__mono">{t}</span>,
          t,
          `Run ${t}, ${d}`,
          <span className="ui-ao-env">{d}</span>,
        )}
      />
    </nav>
  );
}
function He({
  agent: e,
  setSize: t,
  posInSet: n,
  parentOf: r,
  x: i,
  y: a,
  depth: o,
  tools: s,
  live: c,
  branch: l,
  parent: u,
  selected: d,
  faded: f,
  tabStop: p,
  onKeyDown: m,
  onFocus: h,
}) {
  let g = (e.tools ?? [])
      .map((e) => s.find((t) => t.id === e))
      .filter((e) => !!e),
    v = g.length > 4 ? g.slice(0, 3) : g,
    y = l ?? c.cost;
  return (
    <div
      className="ui-ao-card"
      data-agent={e.id}
      data-status={e.status}
      data-selected={d || undefined}
      data-faded={f || undefined}
      style={{
        left: i,
        top: a,
      }}
      tabIndex={p ? 0 : -1}
      role="treeitem"
      aria-level={o + 1}
      aria-setsize={t}
      aria-posinset={n}
      aria-expanded={r || undefined}
      aria-selected={!!d}
      aria-label={`${e.name}, ${e.role}, ${W[e.status]}${u ? `, started by ${u}` : ""}`}
      aria-keyshortcuts="Enter ArrowUp ArrowDown ArrowLeft ArrowRight Home End Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
      onKeyDown={m}
      onFocus={(e) =>
        e.target === e.currentTarget &&
        h?.(e.currentTarget.matches(":focus-visible"))
      }
    >
      <span
        className="ui-ao-card__role"
        aria-hidden="true"
        title={e.retryOf ? `${e.role} · retry` : e.role}
        dir="auto"
      >
        {e.retryOf ? `${e.role} · retry` : e.role}
      </span>
      <span className="ui-ao-card__head">
        <span className="ui-ao-mark" aria-hidden="true">
          <J agent={e} />
        </span>
        <b title={e.name} dir="auto">
          {e.name}
        </b>
        <CQ status={e.status} />
      </span>
      <span className="ui-ao-card__task" title={e.task} dir="auto">
        {e.task}
      </span>
      <span className="ui-ao-card__well">
        {v.length > 0 && (
          <span
            className="ui-ao-tools"
            title={g.map((e) => e.label).join(", ")}
          >
            {v.map((e) => (
              <span key={e.id} className="ui-ao-tool">
                <Icon icon={e.icon} size={11} />
              </span>
            ))}
            {g.length > 4 && (
              <span className="ui-ao-tool ui-ao-tool--more">
                +{g.length - 3}
              </span>
            )}
          </span>
        )}
        <span className="ui-ao-card__model" title={`Model: ${e.model}`}>
          {e.model}
        </span>
        <span
          className="ui-ao-card__cost"
          title={
            l === undefined ? undefined : "This branch, with its sub-agents"
          }
        >
          <span className="ui-ao-num">
            {e.status === "queued" || (l === undefined && !c.priced)
              ? "–"
              : H(y)}
          </span>
          {c.ms !== undefined && (
            <span className="ui-ao-card__time">
              {" · "}
              {ke(c.ms)}
            </span>
          )}
        </span>
      </span>
    </div>
  );
}
let Ue = [112, 88, 128, 96, 104, 80, 120, 92],
  We = [176, 148, 192, 160, 132, 184, 156, 168],
  Ge = [72, 56, 84, 64, 60, 76, 68, 52];
function Ke({ x: e, y: t, seed: n }) {
  let r = n % 8;
  return (
    <div
      className="ui-ao-card"
      data-skel=""
      style={{
        left: e,
        top: t,
      }}
    >
      <span className="ui-ao-card__role ui-ao-skel-role">
        <Skeleton
          width={Ge[r]}
          height={20}
          radius="var(--aui-radius-sm, 5px)"
        />
      </span>
      <span className="ui-ao-card__head">
        <Skeleton width={24} height={24} radius={7} />
        <b className="ui-ao-skel-line">
          <Skeleton width={Ue[r]} height={10} />
        </b>
        <Skeleton width={58} height={20} radius="var(--aui-radius-sm, 5px)" />
      </span>
      <span className="ui-ao-card__task ui-ao-skel-line">
        <Skeleton width={We[r]} height={8} />
      </span>
      <span className="ui-ao-card__well">
        <Skeleton width={20} height={20} radius={5} />
        <span className="ui-ao-card__model ui-ao-skel-line">
          <Skeleton width={[64, 80, 72][r % 3]} height={8} />
        </span>
        <Skeleton width={[60, 44, 52][r % 3]} height={8} />
      </span>
    </div>
  );
}
function CQe({ links: e, agents: t, kept: n, paused: r, part: i, still: a }) {
  let o = (e) => a || Je(e),
    s = new Map();
  for (let r of e) {
    let e = o(t.get(r.to)),
      i = r.dot.join(","),
      a = s.get(i),
      c = !!n && !n.has(r.from);
    s.set(i, {
      at: r.dot,
      muted: a ? a.muted && e : e,
      faded: a ? a.faded && c : c,
    });
  }
  let c = [...e].sort(
    (e, n) => Number(o(t.get(n.to))) - Number(o(t.get(e.to))),
  );
  return i === "dots" ? (
    <svg className="ui-ao-links ui-ao-links--dots" aria-hidden="true">
      {[...s.values()].map((e) => (
        <circle
          key={e.at.join(",")}
          className="ui-ao-dot"
          cx={e.at[0]}
          cy={e.at[1]}
          r={3.5}
          data-muted={e.muted || undefined}
          data-faded={e.faded || undefined}
        />
      ))}
    </svg>
  ) : (
    <svg className="ui-ao-links" aria-hidden="true">
      {c.map((e) => {
        let i = t.get(e.to),
          s = !!n && !n.has(e.to);
        return (
          <g
            key={e.id}
            data-muted={o(i) || undefined}
            data-faded={s || undefined}
          >
            <path className="ui-ao-link" d={e.d} />
            {!a && i?.status === "running" && !r && (
              <Xe d={e.d} seed={e.id.length} />
            )}
          </g>
        );
      })}
    </svg>
  );
}
let Je = (e) => !e || e.status === "queued" || e.status === "stopped",
  Ye = 1500;
function Xe({ d: e, seed: t }) {
  let n = useRef(null),
    r = useRef(null),
    i = "ui-ao-flow" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    useEffect(() => {
      let e = n.current,
        i = r.current;
      if (!e || !i || U()) return;
      let a = e.getTotalLength();
      if (!a) return;
      let o = Math.min(160, a * 0.55),
        s = (e) => (e < 0.5 ? 2 * e * e : 1 - (-2 * e + 2) ** 2 / 2),
        c = performance.now() - ((t * 137) % 2150),
        l = 0,
        u = (t) => {
          let n = (t - c) % 2150,
            r = Math.min(n / Ye, 1),
            d = s(r) * (a + o),
            f = Math.max(0, d - o),
            p = Math.min(d, a);
          if (r >= 1 || f >= a) e.setAttribute("stroke-dasharray", `0 ${a}`);
          else {
            e.setAttribute(
              "stroke-dasharray",
              `0 ${f} ${Math.max(0, p - f)} ${a}`,
            );
            let t = e.getPointAtLength(f),
              n = e.getPointAtLength(p);
            (i.setAttribute("x1", `${t.x}`),
              i.setAttribute("y1", `${t.y}`),
              i.setAttribute("x2", `${n.x + 0.01}`),
              i.setAttribute("y2", `${n.y + 0.01}`));
          }
          l = requestAnimationFrame(u);
        };
      return (
        e.setAttribute("stroke-dasharray", `0 ${a}`),
        (l = requestAnimationFrame(u)),
        () => cancelAnimationFrame(l)
      );
    }, [e, t]),
    (
      <g className="ui-ao-flow">
        <defs>
          <linearGradient ref={r} id={i} gradientUnits="userSpaceOnUse">
            <stop offset="0%" className="ui-ao-flow__stop" stopOpacity={0} />
            <stop offset="100%" className="ui-ao-flow__stop" stopOpacity={1} />
          </linearGradient>
        </defs>
        <path
          ref={n}
          className="ui-ao-flow__line"
          d={e}
          stroke={`url(#${i})`}
        />
      </g>
    )
  );
}
function Ze({ zoom: e, onLocate: t, onFit: n, onZoom: r, onZoomReset: i }) {
  let a = (e, t, n, r) => (
    <button
      type="button"
      className="ui-ao-tb__btn"
      aria-label={e}
      aria-keyshortcuts={r}
      data-tip={r ? `${e}  ${r}` : e}
      onClick={n}
    >
      <Icon icon={t} size={16} />
    </button>
  );
  return (
    <div
      className="ui-ao-tb"
      role="toolbar"
      aria-label="Canvas"
      onKeyDown={(e) => {
        let t = [...e.currentTarget.querySelectorAll("button")].filter(
            (e) => e.offsetParent !== null,
          ),
          n = t.indexOf(document.activeElement),
          r =
            e.key === "ArrowRight"
              ? t[(n + 1) % t.length]
              : e.key === "ArrowLeft"
                ? t[(n - 1 + t.length) % t.length]
                : e.key === "Home"
                  ? t[0]
                  : e.key === "End"
                    ? t[t.length - 1]
                    : undefined;
        !r || n < 0 || (e.preventDefault(), r.focus());
      }}
    >
      {a("Go to the next running agent", Location01Icon, t)}
      <span className="ui-ao-tb__sep" aria-hidden="true" />
      {a("Fit to view", FitToScreenIcon, n, "⇧1")}
      {a("Zoom out", MinusSignIcon, () => r(1 / 1.2), "-")}
      <button
        type="button"
        className="ui-ao-tb__zoom"
        aria-label={`Zoom ${Math.round(e * 100)}%, reset to 100%`}
        data-tip="Reset to 100%"
        onClick={i}
      >
        {Math.round(e * 100)}%
      </button>
      {a("Zoom in", PlusSignIcon, () => r(1.2), "+")}
    </div>
  );
}
let Qe = ["Trace", "Tokens & cost", "Events"],
  $e = {
    Trace: Layers01Icon,
    "Tokens & cost": Coins01Icon,
    Events: CheckListIcon,
  },
  et = {
    Trace: "trace",
    "Tokens & cost": "tokens",
    Events: "events",
  };
function CTt({
  height: e,
  folded: t,
  maxHeight: n,
  tab: r,
  narrow: i,
  order: a,
  agents: o,
  lives: s,
  spans: c,
  events: l,
  now: u,
  paused: d,
  totals: f,
  done: h,
  picked: g,
  openId: v,
  loading: b,
  onTab: te,
  onFold: S,
  onResize: w,
  onResizing: T,
  onPick: E,
}) {
  let D = useRef(null),
    O = Math.max(160, n),
    k = o.size,
    A = b ? 0 : l.filter((e) => e.type === "error").length;
  return (
    <section
      className="ui-ao-run"
      data-folded={t || undefined}
      aria-label="Run"
    >
      {!t && (
        <div
          className="ui-ao-run__grip"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize run panel"
          aria-valuenow={Math.round(e)}
          aria-valuemin={160}
          aria-valuemax={Math.round(O)}
          tabIndex={0}
          onPointerDown={(t) => {
            let n = t.currentTarget;
            (n.setPointerCapture(t.pointerId),
              (D.current = {
                y: t.clientY,
                h: e,
                s: n.getBoundingClientRect().width / n.offsetWidth || 1,
              }),
              T(true));
          }}
          onPointerMove={(e) => {
            let t = D.current;
            t && w(z(t.h - (e.clientY - t.y) / t.s, 160, O));
          }}
          onPointerUp={() => {
            ((D.current = null), T(false));
          }}
          onPointerCancel={() => {
            ((D.current = null), T(false));
          }}
          onDoubleClick={() => w(256)}
          onKeyDown={(t) => {
            let n = t.shiftKey ? 64 : 16;
            if (t.key === "ArrowUp") w(z(e + n, 160, O));
            else if (t.key === "ArrowDown") w(z(e - n, 160, O));
            else if (t.key === "Home") w(160);
            else if (t.key === "End") w(O);
            else return;
            t.preventDefault();
          }}
        />
      )}
      <header className="ui-ao-run__head">
        <div
          className="ui-ao-tabs"
          role="tablist"
          aria-label="Run details"
          onKeyDown={(e) => rovingKey(e, Qe, r, te)}
        >
          {Qe.map((e) => (
            <button
              key={e}
              type="button"
              role="tab"
              id={`ui-ao-tab-${et[e]}`}
              aria-selected={!t && r === e}
              aria-controls={t ? undefined : "ui-ao-run-body"}
              aria-label={
                e === "Events" && A > 0
                  ? `${e}, ${A} ${A === 1 ? "error" : "errors"}`
                  : i
                    ? e
                    : undefined
              }
              tabIndex={r === e ? 0 : -1}
              onClick={() => te(e)}
            >
              <Icon icon={$e[e]} size={14} />
              <span>{e}</span>
              {e === "Events" && A > 0 && (
                <span className="ui-ao-tabs__count">{B.format(A)}</span>
              )}
            </button>
          ))}
        </div>
        {b ? (
          <Loading label="Loading the run summary" className="ui-ao-sum">
            <div data-skel="">
              <span className="ui-ao-skel-dd">
                <Skeleton width={14} height={14} radius="50%" />
                <Skeleton width={28} height={8} />
              </span>
            </div>
            <div className="ui-ao-sum__time" data-skel="">
              <span className="ui-ao-skel-dd">
                <Icon icon={Clock01Icon} size={13} />
                <Skeleton width={38} height={8} />
              </span>
            </div>
            <div className="ui-ao-sum__tokens" data-skel="">
              <span className="ui-ao-skel-dd">
                <Icon icon={SparklesIcon} size={13} />
                <Skeleton width={40} height={8} />
              </span>
            </div>
            <div data-skel="">
              <span className="ui-ao-skel-dd">
                <Skeleton width={40} height={8} />
              </span>
            </div>
          </Loading>
        ) : (
          <dl className="ui-ao-sum" aria-label="Run summary">
            <div title={`${h}/${k} agents done`}>
              <dt className="ui-ao-sr">Agents done</dt>
              <dd>
                <Ie value={k ? h / k : 0} />
                <span className="ui-ao-num">
                  {h}/{k}
                </span>
              </dd>
            </div>
            <div className="ui-ao-sum__time" title={d ? "Paused" : "Elapsed"}>
              <dt className="ui-ao-sr">Elapsed</dt>
              <dd>
                <Icon icon={Clock01Icon} size={13} />
                <span className="ui-ao-num">{Ae(u)}</span>
              </dd>
            </div>
            <div
              className="ui-ao-sum__tokens"
              title={`${B.format(f.tIn)} in · ${B.format(f.tOut)} out · ${B.format(f.tCached)} cached`}
            >
              <dt className="ui-ao-sr">Tokens</dt>
              <dd>
                <Icon icon={SparklesIcon} size={13} />
                <span className="ui-ao-num">{V(f.tIn + f.tOut)}</span>
              </dd>
            </div>
            <div title="Cost so far">
              <dt className="ui-ao-sr">Cost</dt>
              <dd>
                <span className="ui-ao-num ui-ao-sum__cost">{H(f.cost)}</span>
              </dd>
            </div>
          </dl>
        )}
        <button
          type="button"
          className="ui-as-icon-btn ui-ao-run__fold"
          aria-label={t ? "Show run panel" : "Fold run panel"}
          aria-expanded={!t}
          onClick={S}
        >
          <Icon icon={ArrowDown01Icon} size={15} />
        </button>
      </header>
      {!t && (
        <div
          className="ui-ao-run__body"
          id="ui-ao-run-body"
          role="tabpanel"
          aria-labelledby={`ui-ao-tab-${et[r]}`}
          data-picking={g ? "" : undefined}
        >
          {b ? (
            <CRt tab={r} order={a} />
          ) : !a.length && r !== "Events" ? (
            <EmptyState
              bare
              title="No agents yet"
              text={
                r === "Trace"
                  ? "Every LLM and tool call shows up here as a bar once the run starts."
                  : "Tokens and cost per agent show up here once the run starts."
              }
            />
          ) : r === "Trace" ? (
            <CSt
              order={a}
              spans={c}
              now={u}
              picked={g}
              openId={v}
              narrow={i}
              onPick={E}
            />
          ) : r === "Tokens & cost" ? (
            <CCt
              order={a}
              lives={s}
              agents={o}
              totals={f}
              picked={g}
              onPick={E}
            />
          ) : (
            <CDt events={l} agents={o} picked={g} onPick={E} />
          )}
        </div>
      )}
    </section>
  );
}
let nt = [128, 96, 112, 84, 140, 104, 92, 120],
  Y = [
    [0, 96],
    [2, 34],
    [4, 52],
    [10, 28],
    [18, 46],
    [24, 30],
    [36, 42],
    [48, 24],
  ],
  X = [260, 200, 236, 180, 248, 212, 192, 224];
function CRt({ tab: e, order: t }) {
  let n = new Map();
  t.forEach((e) => n.set(e.id, e.parent ? (n.get(e.parent) ?? 0) + 1 : 0));
  let r = (e) => ({
    "--level": Math.min(n.get(e.id) ?? 0, 6),
  });
  return e === "Events" ? (
    <Loading label="Loading events" className="ui-ao-events">
      {X.map((e, t) => (
        <div key={t} className="ui-ao-event" data-skel="">
          <Skeleton width={36} height={8} />
          <Skeleton width={14} height={14} radius={4} />
          <Skeleton width={nt[t] - 24} height={10} className="ui-ao-skel-who" />
          <Skeleton width={e} height={10} />
          <Skeleton
            width={[52, 40, 60, 44][t % 4]}
            height={16}
            radius="calc(var(--aui-radius-sm, 5px) - 1px)"
            className="ui-ao-skel-tag"
          />
        </div>
      ))}
    </Loading>
  ) : e === "Tokens & cost" ? (
    <table
      className="ui-ao-cost"
      aria-label="Tokens and cost per agent"
      aria-busy="true"
    >
      <thead>
        <tr>
          <th scope="col">Agent</th>
          <th scope="col" className="ui-ao-cost__model">
            Model
          </th>
          <th scope="col" data-num>
            Input
          </th>
          <th scope="col" data-num>
            Output
          </th>
          <th scope="col" data-num className="ui-ao-cost__cached">
            Cached
          </th>
          <th scope="col" data-num>
            Cost
          </th>
          <th scope="col" className="ui-ao-cost__share">
            <span className="ui-ao-sr">Share of the cost</span>
          </th>
          <th scope="col" data-num className="ui-ao-cost__branch">
            Branch
          </th>
        </tr>
      </thead>
      <tbody>
        {t.map((e, t) => {
          let n = t % 8,
            i = (e) => (
              <span className="ui-ao-skel-cell" data-num="">
                <Skeleton width={e} height={10} />
              </span>
            );
          return (
            <tr key={e.id} data-skel="">
              <th scope="row">
                <span className="ui-ao-cost__agent" style={r(e)}>
                  <Skeleton width={20} height={20} radius={6} />
                  <Skeleton width={nt[n]} height={10} />
                </span>
              </th>
              <td className="ui-ao-cost__model">
                <span className="ui-ao-skel-cell">
                  <Skeleton width={[64, 80, 72][n % 3]} height={10} />
                </span>
              </td>
              <td data-num>{i(36)}</td>
              <td data-num>{i(32)}</td>
              <td data-num className="ui-ao-cost__cached">
                {i(36)}
              </td>
              <td data-num>{i(40)}</td>
              <td className="ui-ao-cost__share">
                <Skeleton
                  width={`${[64, 28, 44, 16, 52, 36, 22, 40][n]}%`}
                  height={6}
                  radius={3}
                />
              </td>
              <td data-num className="ui-ao-cost__branch" />
            </tr>
          );
        })}
      </tbody>
    </table>
  ) : (
    <div
      className="ui-ao-trace"
      style={{
        "--range": 100,
      }}
    >
      <div className="ui-ao-trace__axis" aria-hidden="true">
        <span>Agent · call</span>
        <span className="ui-ao-trace__ticks" />
        <span />
      </div>
      <Loading label="Loading the trace" className="ui-ao-trace__rows">
        {t.map((e, t) => {
          let n = t % 8,
            [i, a] = Y[n];
          return (
            <div
              key={e.id}
              className="ui-ao-trace__row"
              data-skel=""
              style={r(e)}
            >
              <span className="ui-ao-trace__name">
                <span className="ui-ao-trace__chev" />
                <Skeleton
                  width={20}
                  height={20}
                  radius={6}
                  className="ui-ao-skel-mark"
                />
                <Skeleton width={nt[n]} height={10} />
              </span>
              <span className="ui-ao-trace__track">
                <span
                  className="ui-ao-skel-bar"
                  style={{
                    left: `${i}%`,
                    width: `${a}%`,
                  }}
                >
                  <Skeleton height={10} radius={4} />
                </span>
              </span>
              <span className="ui-ao-trace__len ui-ao-skel-len">
                <Skeleton width={[32, 24, 28][n % 3]} height={8} />
              </span>
            </div>
          );
        })}
      </Loading>
    </div>
  );
}
let Z = 3600,
  it = [
    10,
    15,
    20,
    30,
    45,
    60,
    90,
    120,
    180,
    300,
    450,
    600,
    900,
    1200,
    1800,
    Z,
    2 * Z,
    3 * Z,
    4 * Z,
    6 * Z,
    8 * Z,
    12 * Z,
    18 * Z,
    24 * Z,
    36 * Z,
    48 * Z,
    72 * Z,
    168 * Z,
  ].map((e) => e * 1e3),
  at = [
    2,
    3,
    5,
    10,
    15,
    20,
    30,
    60,
    120,
    300,
    600,
    900,
    1800,
    Z,
    2 * Z,
    3 * Z,
    6 * Z,
    12 * Z,
    24 * Z,
  ].map((e) => e * 1e3),
  ot = (e) =>
    it.find((t) => t >= e * 1.06) ??
    Math.ceil((e * 1.06) / (24 * Z * 1e3)) * 24 * Z * 1e3,
  Q = (e) => {
    let t = Math.round(e / 1e3);
    if (t < 60) return `${t}s`;
    if (t < Z)
      return t % 60 ? `${Math.floor(t / 60)}m ${t % 60}s` : `${t / 60}m`;
    let n = Math.round(t / 60) % 60;
    return n ? `${Math.floor(t / Z)}h ${n}m` : `${t / Z}h`;
  };
function CSt({
  order: e,
  spans: t,
  now: n,
  picked: r,
  openId: i,
  narrow: a,
  onPick: o,
}) {
  let [s, c] = useState({}),
    [l, u] = useState(null),
    d = useRef(null),
    f = useRef(null),
    [p, m] = useState(0);
  useLayoutEffect(() => {
    let e = f.current;
    if (!e) return;
    let t = new ResizeObserver(() => m(e.offsetWidth));
    return (t.observe(e), m(e.offsetWidth), () => t.disconnect());
  }, []);
  let h = a ? 4 : p ? z(Math.floor(p / 88), 2, 8) : 8,
    g = ot(n),
    v =
      at.find((e) => g / e <= h) ??
      Math.ceil(g / h / (24 * Z * 1e3)) * 24 * Z * 1e3,
    y = Array.from(
      {
        length: Math.floor(g / v) + 1,
      },
      (e, t) => t * v,
    ),
    ee = (e) => s[e.id] ?? e.id === i,
    b = useMemo(() => {
      let e = new Map();
      return (
        t.forEach((t) => e.set(t.agent, [...(e.get(t.agent) ?? []), t])),
        e
      );
    }, [t]),
    x = useMemo(() => {
      let t = new Map();
      return (
        e.forEach((e) =>
          t.set(e.id, e.parent ? (t.get(e.parent) ?? 0) + 1 : 0),
        ),
        t
      );
    }, [e]),
    S = [];
  e.forEach((e) => {
    let t = b.get(e.id) ?? [],
      n = t.find((e) => e.kind === "agent");
    (S.push({
      key: e.id,
      agent: e,
      own: n,
      level: x.get(e.id) ?? 0,
    }),
      ee(e) &&
        t
          .filter((e) => e.kind !== "agent")
          .forEach((t) =>
            S.push({
              key: t.id,
              agent: e,
              span: t,
              level: (x.get(e.id) ?? 0) + 1,
            }),
          ));
  });
  let C = l && S.some((e) => e.key === l) ? l : S[0]?.key;
  useEffect(() => {
    if (!i) return;
    let e = d.current?.closest(".ui-ao-run__body"),
      t = d.current?.querySelector(`[data-row="${i}"]`);
    if (!e || !t) return;
    let n = t.offsetTop - 34;
    (n < e.scrollTop || n + 80 > e.scrollTop + e.clientHeight) &&
      e.scrollTo({
        top: Math.max(0, n - 8),
        behavior: U() ? "auto" : "smooth",
      });
  }, [i]);
  let w = (e, t) => {
      if (!e) return null;
      let r = e.end ?? n,
        i = Math.max(1, r - e.start);
      return (
        <span
          className="ui-ao-bar"
          data-kind={e.kind}
          data-status={e.status}
          style={{
            "--s": Math.max(0, e.start),
            "--d": Math.max(0, r - e.start),
          }}
        >
          {t?.map((t) => (
            <i
              key={t.id}
              className="ui-ao-bar__call"
              data-kind={t.kind}
              data-status={t.status}
              style={{
                left: `${((t.start - e.start) / i) * 100}%`,
                width: `${(Math.max(0, Math.min(t.end ?? n, r) - t.start) / i) * 100}%`,
              }}
            />
          ))}
        </span>
      );
    },
    T = (e) => (e ? ke((e.end ?? n) - e.start) : "");
  return (
    <div
      className="ui-ao-trace"
      style={{
        "--range": g,
      }}
    >
      <div className="ui-ao-trace__axis" aria-hidden="true">
        <span>Agent · call</span>
        <span ref={f} className="ui-ao-trace__ticks">
          {y
            .filter((e) => e < g || y.length < 3)
            .map((e) => (
              <span
                key={e}
                style={{
                  "--v": e,
                }}
              >
                {Q(e)}
              </span>
            ))}
        </span>
        <span />
      </div>
      <div
        ref={d}
        className="ui-ao-trace__rows"
        role="tree"
        aria-label="Trace"
        onKeyDown={(e) => {
          let t = document.activeElement?.closest("[data-row]"),
            n = S.find((e) => e.key === t?.dataset.row),
            r = (e) =>
              e &&
              d.current
                ?.querySelector(`[data-row="${CSS.escape(e)}"]`)
                ?.focus();
          if (
            n &&
            !n.span &&
            (e.key === "ArrowRight" || e.key === "ArrowLeft")
          ) {
            e.preventDefault();
            let t = (b.get(n.agent.id)?.length ?? 1) - 1,
              i = ee(n.agent) && t > 0;
            e.key === "ArrowRight"
              ? i
                ? r(S[S.indexOf(n) + 1]?.key)
                : t &&
                  c((e) => ({
                    ...e,
                    [n.agent.id]: true,
                  }))
              : i
                ? c((e) => ({
                    ...e,
                    [n.agent.id]: false,
                  }))
                : r(n.agent.parent);
            return;
          }
          if (n?.span && e.key === "ArrowLeft") {
            (e.preventDefault(), r(n.agent.id));
            return;
          }
          if (n && (e.key === "Enter" || e.key === " ")) {
            (e.preventDefault(), o(n.agent.id));
            return;
          }
          ze(e, "[data-row]");
        }}
      >
        <span className="ui-ao-trace__grid" aria-hidden="true">
          {y.map((e) => (
            <i
              key={e}
              style={{
                "--v": e,
              }}
            />
          ))}
          <b
            className="ui-ao-trace__now"
            style={{
              "--v": n,
            }}
          />
        </span>
        {S.map((e) => {
          let t = !r || r.has(e.agent.id),
            n = e.span ?? e.own,
            a = !e.span && ee(e.agent),
            s = (b.get(e.agent.id)?.length ?? 1) - 1;
          return (
            <div
              key={e.key}
              className="ui-ao-trace__row"
              data-row={e.key}
              data-span={e.span ? "" : undefined}
              data-faded={!t || undefined}
              data-open={e.agent.id === i || undefined}
              role="treeitem"
              aria-level={e.level + 1}
              aria-expanded={e.span || !s ? undefined : a}
              aria-selected={e.span ? undefined : e.agent.id === i}
              aria-label={
                e.span
                  ? `${e.span.name}, ${e.span.kind === "llm" ? "LLM call" : "tool call"}, ${e.span.status === "running" ? "running" : T(e.span)}${e.span.detail ? `, ${e.span.detail}` : ""}`
                  : `${e.agent.name}, ${W[e.agent.status]}${n ? `, ${T(n)}` : ""}`
              }
              tabIndex={C === e.key ? 0 : -1}
              style={{
                "--level": Math.min(e.level, 6),
              }}
              onFocus={() => u(e.key)}
              onClick={() => o(e.agent.id)}
            >
              <span className="ui-ao-trace__name">
                {!e.span &&
                  (s > 0 ? (
                    <button
                      type="button"
                      className="ui-ao-trace__chev"
                      tabIndex={-1}
                      aria-hidden="true"
                      data-open={a || undefined}
                      onClick={(t) => {
                        (t.stopPropagation(),
                          c((t) => ({
                            ...t,
                            [e.agent.id]: !a,
                          })));
                      }}
                    >
                      <Icon icon={ArrowRight01Icon} size={11} stroke={2.2} />
                    </button>
                  ) : (
                    <span className="ui-ao-trace__chev" aria-hidden="true" />
                  ))}
                {e.span ? (
                  <span
                    className="ui-ao-swatch"
                    data-kind={e.span.kind}
                    data-status={e.span.status}
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    className="ui-ao-mark ui-ao-mark--small"
                    aria-hidden="true"
                  >
                    <J agent={e.agent} />
                  </span>
                )}
                <span
                  className="ui-ao-trace__title"
                  dir="auto"
                  title={e.span ? e.span.name : e.agent.name}
                >
                  {e.span ? e.span.name : e.agent.name}
                </span>
                {e.span?.detail && (
                  <span
                    className="ui-ao-trace__detail"
                    title={e.span.detail}
                    dir="auto"
                  >
                    {e.span.detail}
                  </span>
                )}
                {!e.span && e.agent.status !== "done" && (
                  <span
                    className="ui-ao-trace__state"
                    data-status={e.agent.status}
                    title={W[e.agent.status]}
                  >
                    <K status={e.agent.status} />
                  </span>
                )}
              </span>
              <span className="ui-ao-trace__track">
                {w(n, !e.span && !a ? b.get(e.agent.id)?.slice(1) : undefined)}
              </span>
              <span className="ui-ao-trace__len ui-ao-num">
                {e.agent.status === "queued" ? "Queued" : T(n)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function CCt({
  order: e,
  lives: t,
  agents: n,
  totals: r,
  picked: i,
  onPick: a,
}) {
  let [o, s] = useState(null),
    c = new Map();
  e.forEach((e) => c.set(e.id, e.parent ? (c.get(e.parent) ?? 0) + 1 : 0));
  let l = (n) =>
      (t.get(n)?.cost ?? 0) +
      e.filter((e) => e.parent === n).reduce((e, t) => e + l(t.id), 0),
    u = Math.max(1e-4, ...e.map((e) => t.get(e.id)?.cost ?? 0)),
    d = o && n.has(o) ? o : e[0]?.id;
  return (
    <table className="ui-ao-cost" aria-label="Tokens and cost per agent">
      <thead>
        <tr>
          <th scope="col">Agent</th>
          <th scope="col" className="ui-ao-cost__model">
            Model
          </th>
          <th scope="col" data-num>
            Input
          </th>
          <th scope="col" data-num>
            Output
          </th>
          <th scope="col" data-num className="ui-ao-cost__cached">
            Cached
          </th>
          <th scope="col" data-num>
            Cost
          </th>
          <th scope="col" className="ui-ao-cost__share">
            <span className="ui-ao-sr">Share of the cost</span>
          </th>
          <th scope="col" data-num className="ui-ao-cost__branch">
            Branch
          </th>
        </tr>
      </thead>
      <tbody
        onKeyDown={(e) =>
          e.key === "Enter" || e.key === " " ? undefined : ze(e, "tr[tabindex]")
        }
      >
        {e.map((n) => {
          let r = t.get(n.id),
            o = e.some((e) => e.parent === n.id);
          return (
            <tr
              key={n.id}
              data-faded={(i && !i.has(n.id)) || undefined}
              tabIndex={d === n.id ? 0 : -1}
              aria-label={`${n.name}: ${B.format(r.tokensIn)} input, ${B.format(r.tokensOut)} output, ${B.format(r.tokensCached)} cached tokens, ${H(r.cost)}${o ? `, branch ${H(l(n.id))}` : ""}`}
              onFocus={() => s(n.id)}
              onClick={() => a(n.id)}
              onKeyDown={(e) => {
                (e.key === "Enter" || e.key === " ") &&
                  (e.preventDefault(), a(n.id));
              }}
            >
              <th scope="row">
                <span
                  className="ui-ao-cost__agent"
                  style={{
                    "--level": Math.min(c.get(n.id) ?? 0, 6),
                  }}
                >
                  <span
                    className="ui-ao-mark ui-ao-mark--small"
                    aria-hidden="true"
                  >
                    <J agent={n} />
                  </span>
                  <span className="ui-ao-cost__name" dir="auto" title={n.name}>
                    {n.name}
                  </span>
                </span>
              </th>
              <td className="ui-ao-cost__model" title={n.model}>
                {n.model}
              </td>
              <td data-num>
                {n.status === "queued" || !r.counted ? "–" : V(r.tokensIn)}
              </td>
              <td data-num>
                {n.status === "queued" || !r.counted ? "–" : V(r.tokensOut)}
              </td>
              <td data-num className="ui-ao-cost__cached">
                {n.status === "queued" || !r.counted ? "–" : V(r.tokensCached)}
              </td>
              <td data-num data-strong>
                {n.status === "queued" || !r.priced ? "–" : H(r.cost)}
              </td>
              <td className="ui-ao-cost__share" aria-hidden="true">
                <span className="ui-ao-cost__bar">
                  <i
                    style={{
                      width: `${(r.cost / u) * 100}%`,
                    }}
                  />
                </span>
              </td>
              <td data-num className="ui-ao-cost__branch">
                {o ? H(l(n.id)) : ""}
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Run</th>
          <td className="ui-ao-cost__model" />
          <td data-num>{V(r.tIn)}</td>
          <td data-num>{V(r.tOut)}</td>
          <td data-num className="ui-ao-cost__cached">
            {V(r.tCached)}
          </td>
          <td data-num data-strong>
            {H(r.cost)}
          </td>
          <td className="ui-ao-cost__share" />
          <td data-num className="ui-ao-cost__branch" />
        </tr>
      </tfoot>
    </table>
  );
}
let lt = {
    start: PlayIcon,
    handoff: WorkflowSquare01Icon,
    tool: Task01Icon,
    approval: Clock01Icon,
    error: Alert02Icon,
    retry: RepeatIcon,
    done: Tick02Icon,
  },
  ut = {
    start: "Start",
    handoff: "Handoff",
    tool: "Tool call",
    approval: "Approval",
    error: "Error",
    retry: "Retry",
    done: "Done",
  };
function CDt({ events: e, agents: t, picked: n, onPick: r }) {
  let [i, a] = useState(null);
  if (!e.length)
    return (
      <EmptyState
        bare
        title="Nothing yet"
        text="Handoffs, tool calls and errors show up here as the run goes."
      />
    );
  let o = i && e.some((e) => e.id === i) ? i : e[0].id;
  return (
    <ol
      className="ui-ao-events"
      aria-label="Events, newest first"
      onKeyDown={(e) => ze(e, "button[data-event]")}
    >
      {e.map((e) => {
        let i = t.get(e.agent);
        return (
          <li key={e.id} data-faded={(n && !n.has(e.agent)) || undefined}>
            <button
              type="button"
              data-event={e.id}
              className="ui-ao-event"
              data-type={e.type}
              aria-label={`${Ae(e.at)}, ${i?.name ?? "Run"}, ${ut[e.type]}: ${e.text}`}
              tabIndex={o === e.id ? 0 : -1}
              onFocus={() => a(e.id)}
              onClick={() => i && r(i.id)}
            >
              <span className="ui-ao-event__at ui-ao-num">{Ae(e.at)}</span>
              <Icon icon={lt[e.type]} size={14} />
              <span className="ui-ao-event__who" dir="auto" title={i?.name}>
                {i?.name ?? "Run"}
              </span>
              <span className="ui-ao-event__text" dir="auto" title={e.text}>
                {e.text}
              </span>
              <span className="ui-ao-tag" data-type={e.type}>
                {ut[e.type]}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
let ft = ["Overview", "Tasks", "Context"];
function CPt({
  agent: e,
  live: t,
  branch: n,
  parent: r,
  kids: a,
  retry: o,
  retryOf: s,
  tools: c,
  sheet: l,
  panelRef: u,
  onPick: d,
  onResolve: f,
  onClose: m,
}) {
  let [h, g] = useState("Overview"),
    v = e.tasks ?? [],
    y = [
      ...new Set([
        ...(e.tools ?? []),
        ...v.flatMap((e) => (e.tool ? [e.tool] : [])),
      ]),
    ]
      .map((e) => ({
        tool: c.find((t) => t.id === e),
        id: e,
        calls: v.filter((t) => t.tool === e).length,
      }))
      .sort((e, t) => t.calls - e.calls),
    b = useMemo(() => G(e, c), [e, c]),
    x = (e) => {
      (f(e),
        requestAnimationFrame(() =>
          u.current
            ?.querySelector('[role="tab"][aria-selected="true"]')
            ?.focus(),
        ));
    },
    w = (e, t) => (
      <li key={e.id}>
        <button
          type="button"
          className="ui-ao-row"
          aria-label={`${e.name}, ${t ?? e.model}, ${W[e.status]}`}
          onClick={() => d(e.id)}
        >
          <span className="ui-ao-mark ui-ao-mark--small" aria-hidden="true">
            <J agent={e} />
          </span>
          <span className="ui-ao-row__name" dir="auto" title={e.name}>
            {e.name}
          </span>
          <span className="ui-ao-row__meta">{t ?? e.model}</span>
          <CQ status={e.status} />
        </button>
      </li>
    );
  return (
    <aside
      ref={u}
      className="ui-ao-panel"
      data-sheet={l || undefined}
      tabIndex={-1}
      aria-labelledby="ui-ao-panel-title"
      role={l ? "dialog" : "region"}
      aria-modal={l || undefined}
      onKeyDown={l ? Le : undefined}
    >
      <header className="ui-ao-panel__head">
        <span className="ui-ao-mark ui-ao-mark--big" aria-hidden="true">
          <J agent={e} />
        </span>
        <span className="ui-ao-panel__title">
          <b id="ui-ao-panel-title" title={e.name} dir="auto">
            {e.name}
          </b>
          <small title={[e.model, e.role].filter(Boolean).join(" · ")}>
            {[e.model, e.role].filter(Boolean).join(" · ")}
          </small>
        </span>
        <CQ status={e.status} />
        <button
          type="button"
          className="ui-as-icon-btn"
          aria-label="Close agent panel"
          aria-keyshortcuts="Escape"
          onClick={m}
        >
          <Icon icon={Cancel01Icon} size={15} />
        </button>
      </header>
      <div
        className="ui-ao-panel__tabs"
        role="tablist"
        aria-label={`${e.name} details`}
        onKeyDown={(e) => rovingKey(e, ft, h, g)}
      >
        {ft.map((e) => (
          <button
            key={e}
            type="button"
            role="tab"
            id={`ui-ao-ptab-${e}`}
            aria-selected={h === e}
            aria-controls="ui-ao-panel-body"
            tabIndex={h === e ? 0 : -1}
            onClick={() => g(e)}
          >
            {e}
            {e === "Tasks" && v.length > 0 && (
              <span className="ui-ao-panel__count">{v.length}</span>
            )}
          </button>
        ))}
      </div>
      <div
        className="ui-ao-panel__body"
        id="ui-ao-panel-body"
        role="tabpanel"
        tabIndex={0}
        aria-labelledby={`ui-ao-ptab-${h}`}
        data-tab={h}
      >
        {h === "Overview" && (
          <>
            <p className="ui-ao-panel__task" dir="auto">
              {e.task}
            </p>
            {e.status === "waiting" && e.ask && (
              <div
                className="ui-ao-note"
                role="group"
                aria-label="Waiting for your answer"
              >
                <span className="ui-ao-note__text">
                  <Icon icon={Clock01Icon} size={14} />
                  <span dir="auto">{e.ask}</span>
                </span>
                <span className="ui-ao-note__actions">
                  <button
                    type="button"
                    className="ui-ao-btn"
                    onClick={() => x("reject")}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="ui-ao-btn ui-ao-btn--primary"
                    onClick={() => x("approve")}
                  >
                    <Icon icon={Tick02Icon} size={14} />
                    Approve
                  </button>
                </span>
              </div>
            )}
            {e.error && (
              <div className="ui-ao-note" data-tone="error">
                <span className="ui-ao-note__text">
                  <Icon icon={Alert02Icon} size={14} />
                  <span dir="auto">{e.error}</span>
                </span>
                {o && (
                  <button
                    type="button"
                    className="ui-ao-link-btn"
                    onClick={() => d(o.id)}
                  >
                    {"Retried as "}
                    {o.name}
                    <Icon icon={ArrowRight01Icon} size={12} />
                  </button>
                )}
              </div>
            )}
            <dl className="ui-ao-stats">
              <div>
                <dt>Time</dt>
                <dd className="ui-ao-num">
                  {t.ms === undefined ? "–" : ke(t.ms)}
                </dd>
              </div>
              <div
                title={`${B.format(t.tokensIn)} in · ${B.format(t.tokensOut)} out · ${B.format(t.tokensCached)} cached`}
              >
                <dt>Tokens</dt>
                <dd className="ui-ao-num">
                  {e.status === "queued" || !t.counted
                    ? "–"
                    : V(t.tokensIn + t.tokensOut)}
                </dd>
              </div>
              <div>
                <dt>Cost</dt>
                <dd className="ui-ao-num">
                  {e.status === "queued" || !t.priced ? "–" : H(t.cost)}
                </dd>
              </div>
              {n === undefined ? (
                <div>
                  <dt>Cached</dt>
                  <dd className="ui-ao-num">
                    {e.status === "queued" || !t.counted
                      ? "–"
                      : V(t.tokensCached)}
                  </dd>
                </div>
              ) : (
                <div title="The agent and everything it started">
                  <dt>Branch</dt>
                  <dd className="ui-ao-num">{H(n)}</dd>
                </div>
              )}
            </dl>
            {y.length > 0 && (
              <section className="ui-ao-section">
                <h3 className="ui-ao-label">Tools</h3>
                <ul className="ui-ao-list">
                  {y.map((e) => (
                    <li key={e.id} className="ui-ao-row" data-static>
                      <span
                        className="ui-ao-tool ui-ao-tool--row"
                        aria-hidden="true"
                      >
                        {e.tool ? <Icon icon={e.tool.icon} size={12} /> : null}
                      </span>
                      <span className="ui-ao-row__name">
                        {e.tool?.label ?? e.id}
                      </span>
                      <span className="ui-ao-row__meta ui-ao-num">
                        {e.calls === 0
                          ? "Not used"
                          : e.calls === 1
                            ? "1 call"
                            : `${e.calls} calls`}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {a.length > 0 && (
              <section className="ui-ao-section">
                <h3 className="ui-ao-label">
                  {"Sub-agents "}
                  <span className="ui-ao-num">
                    {a.filter((e) => e.status === "done").length}/{a.length}
                  </span>
                </h3>
                <ul className="ui-ao-list">{a.map((e) => w(e))}</ul>
              </section>
            )}
            {(r || s) && (
              <section className="ui-ao-section">
                <h3 className="ui-ao-label">{s ? "Retries" : "Started by"}</h3>
                <ul className="ui-ao-list">
                  {s ? w(s, "Attempt 1") : r && w(r)}
                </ul>
              </section>
            )}
          </>
        )}
        {h === "Tasks" &&
          (v.length ? (
            <CMt rows={v} tools={c} name={e.name} />
          ) : (
            <EmptyState
              bare
              title="No tasks yet"
              text={
                e.status === "queued"
                  ? "It starts once the agent before it is done."
                  : "Completed tasks show up here."
              }
            />
          ))}
        {h === "Context" && (
          <ContextMap
            blocks={b.blocks}
            limit={b.limit}
            model={e.model}
            modelIcon={<J agent={e} />}
          />
        )}
      </div>
    </aside>
  );
}
function CMt({ rows: e, tools: t, name: n }) {
  let r = e.filter((e) => (e.status ?? "done") === "done").length;
  return (
    <section className="ui-ao-section">
      <h3 className="ui-ao-label">
        {"Tasks "}
        <span className="ui-ao-num">
          {r}/{e.length}
        </span>
      </h3>
      <ul className="ui-ao-todo" aria-label={`Tasks of ${n}`}>
        {e.map((e, n) => {
          let r = e.status ?? "done",
            a = t.find((t) => t.id === e.tool);
          return (
            <li key={n} className="ui-ao-todo__item" data-status={r}>
              <span
                className="ui-ao-todo__check"
                role="img"
                aria-label={
                  r === "done"
                    ? "Done"
                    : r === "running"
                      ? "In progress"
                      : "Failed"
                }
              >
                {r === "running" ? (
                  <Fe />
                ) : (
                  <Icon
                    icon={r === "failed" ? Alert02Icon : Tick02Icon}
                    size={10}
                    stroke={2.6}
                  />
                )}
              </span>
              <span className="ui-ao-todo__body">
                <span className="ui-ao-todo__task" title={e.task} dir="auto">
                  {e.task}
                </span>
                <span className="ui-ao-todo__meta">
                  {a && (
                    <>
                      <Icon icon={a.icon} size={12} />
                      <span className="ui-ao-todo__tool">{a.label}</span>
                      <i aria-hidden="true">·</i>
                    </>
                  )}
                  <span
                    className="ui-ao-todo__result"
                    title={r === "running" ? undefined : e.result || undefined}
                    dir="auto"
                  >
                    {r === "running" ? "Working on it…" : e.result || "–"}
                  </span>
                </span>
              </span>
              <span className="ui-ao-todo__nums ui-ao-num">
                <span>{V(e.tokens)}</span>
                <span>{r === "running" ? "…" : e.ms ? ke(e.ms) : "–"}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
function ht(e) {
  let t = 20 * e;
  for (; t < 16;) t *= 2;
  return t;
}

export { AgentOrchestrationScreen, sampleAgents, sampleTools, sampleEvents, sampleElapsed };
