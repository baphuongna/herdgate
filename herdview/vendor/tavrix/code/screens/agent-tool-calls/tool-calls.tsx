/* eslint-disable @typescript-eslint/ban-ts-comment, react-hooks/exhaustive-deps, react-hooks/refs, react-hooks/immutability, prefer-const, no-var, @typescript-eslint/no-unused-expressions, react/display-name, react-hooks/preserve-manual-memoization --
   kept exactly as upstream wrote it so the screen behaves the same; measured against the upstream site. */
// @ts-nocheck -- faithful conversion of upstream's minified agent-tool-calls chunk (~120 KB of JS); the typed API is in ./index.tsx.
/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import {
  createElement,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  AnalyticsIcon,
  AppShell,
  Book02Icon,
  EmptyState,
  Icon,
  Loading,
  Plug01Icon,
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
  Calendar03Icon,
  SidebarLeftIcon_r as Cancel01Icon,
  Clock01Icon,
  Copy01Icon,
  PlusSignIcon,
  Tick02Icon,
} from "../app-shell/icons";
import { CheckmarkCircle02Icon, Location01Icon } from "../agent-chat/icons";
import { ToolsIcon } from "../agent-analytics/icons";
import { PauseIcon } from "../agents/icons";
import {
  Alert02Icon,
  FitToScreenIcon,
  MinusSignIcon,
  PlayCircleIcon,
  PlayIcon,
  RepeatIcon,
  WorkflowSquare01Icon,
} from "../workflow-builder/icons";
import { IntegrationPicker } from "../../components/integration-picker";

var ArrowDataTransferHorizontalIcon = [
    [
      "path",
      {
        d: "M19 9H6.65856C5.65277 9 5.14987 9 5.02472 8.69134C4.89957 8.38268 5.25517 8.01942 5.96637 7.29289L8.21091 5",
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
        d: "M5 15H17.3414C18.3472 15 18.8501 15 18.9753 15.3087C19.1004 15.6173 18.7448 15.9806 18.0336 16.7071L15.7891 19",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.5",
        key: "1",
      },
    ],
  ],
  toolCallsNav = [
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
      label: "Tools",
      icon: ToolsIcon,
    },
  ],
  toolCallsGroups = [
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
  sampleAgent = {
    id: "ops-agent",
    name: "Ops agent",
    task: "Watches failed payments, finds out why and keeps #ops posted",
    model: "Sonnet 5.5",
    maker: "anthropic",
  };
function WebLogo() {
  let e = (e, t) => {
    let n = (e) =>
      `${24 + 22 * Math.cos((e * Math.PI) / 180)} ${24 + 22 * Math.sin((e * Math.PI) / 180)}`;
    return `M24 24L${n(e)}A22 22 0 0 1 ${n(t)}Z`;
  };
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d={e(210, 330)} fill="#EA4335" />
      <path d={e(330, 450)} fill="#FBBC04" />
      <path d={e(90, 210)} fill="#34A853" />
      <circle cx="24" cy="24" r="10.5" fill="#fff" />
      <circle cx="24" cy="24" r="8.2" fill="#1A73E8" />
    </svg>
  );
}
function FilesLogo() {
  let e = "ui-atc-folder" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg viewBox="0 0 32 26" aria-hidden="true">
      <defs>
        <linearGradient id={`${e}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3E9FDF" />
          <stop offset="1" stopColor="#2B88D2" />
        </linearGradient>
        <linearGradient id={`${e}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#74C9F9" />
          <stop offset="1" stopColor="#5BB6EE" />
        </linearGradient>
      </defs>
      <path
        d="M3.2 0h7.6c1.1 0 1.8.3 2.6 1l1.5 1.3c.6.5 1.2.7 2 .7h11.9A3.2 3.2 0 0 1 32 6.2v16.6a3.2 3.2 0 0 1-3.2 3.2H3.2A3.2 3.2 0 0 1 0 22.8V3.2A3.2 3.2 0 0 1 3.2 0Z"
        fill={`url(#${e}b)`}
      />
      <rect y="5" width="32" height="21" rx="3.2" fill={`url(#${e}f)`} />
      <rect
        x="0.6"
        y="5.3"
        width="30.8"
        height="0.8"
        rx="0.4"
        fill="#fff"
        opacity="0.28"
      />
      <rect y="21.2" width="32" height="0.7" fill="#fff" opacity="0.22" />
      <rect y="22.8" width="32" height="0.7" fill="#fff" opacity="0.16" />
    </svg>
  );
}
var sampleTools = [
    {
      id: "web",
      name: "Web",
      fn: "browse",
      logo: <WebLogo />,
      source: "Built-in · Browser",
      description: "Searches the web and reads the pages it finds",
      features: [
        "Search the web",
        "Read any page as text",
        "Check status pages",
      ],
      params: [
        {
          name: "query",
          type: "string",
        },
        {
          name: "url",
          type: "string",
        },
      ],
    },
    {
      id: "files",
      name: "Files",
      fn: "read_file",
      logo: <FilesLogo />,
      source: "Workspace",
      description: "Reads and lists the files in the team's workspace",
      features: ["Read files and exports", "List folders", "Find runbooks"],
      params: [
        {
          name: "path",
          type: "string",
          required: true,
        },
      ],
    },
    {
      id: "notion",
      name: "Notion",
      fn: "search_docs",
      logo: createElement(
        () => (
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            className="ui-atc-mark-ink"
          >
            <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />
          </svg>
        ),
        {},
      ),
      source: "MCP · Notion",
      description: "Finds answers in the help center's articles",
      features: [
        "Search pages and databases",
        "Quote articles in answers",
        "Read runbooks",
      ],
      params: [
        {
          name: "query",
          type: "string",
          required: true,
        },
        {
          name: "top_k",
          type: "number",
        },
      ],
    },
    {
      id: "stripe",
      name: "Stripe",
      fn: "get_payment",
      logo: createElement(
        () => (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect width="24" height="24" rx="6" fill="#635BFF" />
            <path
              fill="#fff"
              transform="translate(5 5) scale(0.5833)"
              d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
            />
          </svg>
        ),
        {},
      ),
      source: "API · Stripe",
      description: "Looks up a payment, its customer and why it failed",
      features: [
        "Look up payments and refunds",
        "See why a payment failed",
        "Read customer details",
      ],
      params: [
        {
          name: "payment_id",
          type: "string",
          required: true,
        },
      ],
    },
    {
      id: "linear",
      name: "Linear",
      fn: "create_issue",
      logo: createElement(
        () => (
          <svg viewBox="0 0 24 24" fill="#5E6AD2" aria-hidden="true">
            <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" />
          </svg>
        ),
        {},
      ),
      source: "API · Linear",
      description: "Opens an issue for the team that owns the problem",
      features: [
        "Open issues for the right team",
        "Set priority and labels",
        "Link issues to incidents",
      ],
      params: [
        {
          name: "title",
          type: "string",
          required: true,
        },
        {
          name: "team",
          type: "string",
          required: true,
        },
        {
          name: "priority",
          type: "string",
        },
      ],
    },
    {
      id: "slack",
      name: "Slack",
      fn: "post_message",
      logo: createElement(
        () => (
          <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
            <path
              d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"
              fill="#36C5F0"
            />
            <path
              d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"
              fill="#36C5F0"
            />
            <g transform="translate(26.28 0)">
              <path
                d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"
                fill="#2EB67D"
              />
              <path
                d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"
                fill="#2EB67D"
              />
            </g>
            <g transform="translate(0 26.28)">
              <path
                d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"
                fill="#E01E5A"
              />
              <path
                d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"
                fill="#E01E5A"
              />
            </g>
            <g transform="translate(26.28 26.28)">
              <path
                d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"
                fill="#ECB22E"
              />
              <path
                d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"
                fill="#ECB22E"
              />
            </g>
          </svg>
        ),
        {},
      ),
      source: "API · Slack",
      description: "Posts a message to a channel",
      features: [
        "Post updates to channels",
        "Mention the people on call",
        "Reply in threads",
      ],
      mode: "ask",
      params: [
        {
          name: "channel",
          type: "string",
          required: true,
        },
        {
          name: "text",
          type: "string",
          required: true,
        },
      ],
    },
    {
      id: "gmail",
      name: "Gmail",
      fn: "send_email",
      logo: createElement(
        () => (
          <svg viewBox="52 42 88 66" aria-hidden="true">
            <path fill="#4285F4" d="M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6" />
            <path fill="#34A853" d="M120 108h14c3.32 0 6-2.69 6-6V59l-20 15" />
            <path
              fill="#FBBC04"
              d="M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2"
            />
            <path fill="#EA4335" d="M72 74V48l24 18 24-18v26L96 92" />
            <path
              fill="#C5221F"
              d="M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2"
            />
          </svg>
        ),
        {},
      ),
      source: "API · Gmail",
      description: "Emails a customer about their payment",
      features: [
        "Email customers",
        "Use your reply templates",
        "Keep a copy in the thread",
      ],
      mode: "off",
      params: [
        {
          name: "to",
          type: "string",
          required: true,
        },
        {
          name: "subject",
          type: "string",
          required: true,
        },
        {
          name: "body",
          type: "string",
          required: true,
        },
      ],
    },
  ],
  toolCatalog = [
    {
      id: "github",
      name: "GitHub",
      fn: "search_code",
      logo: createElement(
        () => (
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            className="ui-atc-mark-ink"
          >
            <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
          </svg>
        ),
        {},
      ),
      source: "API · GitHub",
      description: "Searches code and reads pull requests and issues",
      features: [
        "Search code across repos",
        "Read pull requests",
        "Comment on issues",
      ],
      params: [
        {
          name: "query",
          type: "string",
          required: true,
        },
      ],
    },
    {
      id: "hubspot",
      name: "HubSpot",
      fn: "get_contact",
      logo: createElement(
        () => (
          <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
            <path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z" />
          </svg>
        ),
        {},
      ),
      source: "API · HubSpot",
      description: "Looks up customers, their company and their deals",
      features: [
        "Find contacts and companies",
        "See open deals",
        "Log notes on a contact",
      ],
      params: [
        {
          name: "email",
          type: "string",
          required: true,
        },
      ],
    },
    {
      id: "drive",
      name: "Google Drive",
      fn: "read_doc",
      logo: createElement(
        () => (
          <svg viewBox="0 0 87.3 78" aria-hidden="true">
            <path
              fill="#0066DA"
              d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
            />
            <path
              fill="#00AC47"
              d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z"
            />
            <path
              fill="#EA4335"
              d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
            />
            <path
              fill="#00832D"
              d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
            />
            <path
              fill="#2684FC"
              d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
            />
            <path
              fill="#FFBA00"
              d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
            />
          </svg>
        ),
        {},
      ),
      source: "API · Google",
      description: "Finds and reads docs, sheets and slides",
      features: [
        "Search the team's drive",
        "Read docs and sheets",
        "Quote a sheet's numbers",
      ],
      params: [
        {
          name: "query",
          type: "string",
          required: true,
        },
      ],
    },
  ],
  SAMPLE_NOW = new Date(2026, 10, 19, 9, 41, 0).getTime(),
  SAMPLE_RUN = "run_8f3a2c",
  N = 1e3,
  P = 60 * N,
  ye = 60 * P,
  F = (e, t, n, r, i, a, o, s, c = SAMPLE_RUN, l) => ({
    id: e,
    tool: t,
    at: SAMPLE_NOW - n,
    status: r,
    input: i,
    ms: a,
    output: o,
    tokens: s,
    run: c,
    error: l,
  }),
  sampleCalls = [
    F("c20", "web", 2 * N, "running", {
      query: "commerzbank card payments declined today",
    }),
    F("c19", "slack", 38 * N, "waiting", {
      channel: "#ops",
      text: "Card payments from DE fail since 09:12 – 41 so far, almost all do_not_honor from one issuer. LIN-482 is open.",
    }),
    F(
      "c18",
      "files",
      52 * N,
      "done",
      {
        path: "exports/failed-payments-2026-11-19.csv",
      },
      420,
      "41 rows – do_not_honor 38, expired_card 2, processing_error 1",
      2120,
    ),
    F(
      "c17",
      "linear",
      70 * N,
      "done",
      {
        title: "Card payments from DE failing since 09:12",
        team: "Payments",
        priority: "High",
      },
      820,
      "LIN-482 created and assigned to Payments",
      140,
    ),
    F(
      "c16",
      "stripe",
      100 * N,
      "done",
      {
        payment_id: "pi_3QK8xL2eZvKYlo2C1",
      },
      640,
      "Declined by the issuer – do_not_honor · Commerzbank · Visa debit",
      410,
    ),
    F(
      "c15",
      "stripe",
      125 * N,
      "failed",
      {
        payment_id: "pi_3QK8xL2eZvKYl",
      },
      380,
      undefined,
      60,
      SAMPLE_RUN,
      "404 – No such payment_intent: pi_3QK8xL2eZvKYl",
    ),
    F(
      "c14",
      "notion",
      160 * N,
      "done",
      {
        query: "card declined do_not_honor",
        top_k: 3,
      },
      920,
      "3 articles – Why a card gets declined · Issuer outages · Retrying a payment",
      1210,
    ),
    F(
      "c13",
      "files",
      250 * N,
      "done",
      {
        path: "runbooks/issuer-outage.md",
      },
      180,
      "Runbook – confirm the issuer, post in #ops, pause retries for 30 minutes",
      860,
    ),
    F(
      "c12",
      "web",
      300 * N,
      "done",
      {
        url: "https://status.stripe.com",
      },
      1930,
      "All systems operational – no incidents today",
      940,
    ),
    F(
      "c11",
      "web",
      340 * N,
      "done",
      {
        query: "commerzbank card outage today",
      },
      2310,
      "5 results – two posts on Downdetector, one news item from 09:20",
      1760,
    ),
    F(
      "c10",
      "web",
      380 * N,
      "failed",
      {
        url: "https://www.commerzbank.de/status",
      },
      15e3,
      undefined,
      0,
      SAMPLE_RUN,
      "Timed out after 15s",
    ),
    F(
      "c09",
      "slack",
      22 * P,
      "rejected",
      {
        channel: "#general",
        text: "Heads up: payments are down",
      },
      undefined,
      undefined,
      undefined,
      "run_7d10e4",
    ),
    F(
      "c08",
      "linear",
      48 * P,
      "done",
      {
        title: "Refund for order 10482 failed twice",
        team: "Support",
        priority: "Medium",
      },
      760,
      "LIN-479 created and assigned to Support",
      130,
      "run_7d10e4",
    ),
    F(
      "c07",
      "notion",
      72 * P,
      "done",
      {
        query: "refund failed insufficient funds",
        top_k: 3,
      },
      880,
      "2 articles – Refunds that fail · Refunding to a closed card",
      980,
      "run_7d10e4",
    ),
    F(
      "c06",
      "stripe",
      90 * P,
      "done",
      {
        payment_id: "re_3QK2bA2eZvKYlo2R7",
      },
      640,
      "Refund failed twice – insufficient_funds on the balance",
      310,
      "run_7d10e4",
    ),
    F(
      "c05",
      "slack",
      588e5,
      "done",
      {
        channel: "#ops",
        text: "Daily check: 12 failed payments yesterday, nothing unusual.",
      },
      540,
      "Posted to #ops",
      40,
      "run_6b92a1",
    ),
    F(
      "c04",
      "files",
      6012e4,
      "done",
      {
        path: "exports/failed-payments-2026-11-18.csv",
      },
      380,
      "12 rows",
      640,
      "run_6b92a1",
    ),
    F(
      "c03",
      "stripe",
      666e5,
      "failed",
      {
        payment_id: "pi_3QJx0a2eZvKYlo2C9",
      },
      260,
      undefined,
      50,
      "run_6b92a1",
      "429 – Rate limited, try again in 20s",
    ),
    F(
      "c02",
      "stripe",
      6666e4,
      "done",
      {
        payment_id: "pi_3QJx0a2eZvKYlo2C9",
      },
      590,
      "Succeeded on the second try – 3-D Secure passed",
      380,
      "run_6b92a1",
    ),
    F(
      "c01",
      "web",
      7212e4,
      "done",
      {
        query: "visa 3ds outage europe",
      },
      2480,
      "5 results – no outage reported",
      1420,
      "run_6b92a1",
    ),
  ],
  sampleResults = {
    c20: {
      ms: 4400,
      output:
        "5 results – Downdetector shows a spike since 09:05, a post from Commerzbank support",
      tokens: 1840,
    },
    c19: {
      ms: 610,
      output: "Posted to #ops",
      tokens: 40,
    },
  },
  upcomingCalls = [
    {
      tool: "web",
      input: {
        url: "https://allestoerungen.de/stoerung/commerzbank/",
      },
      plan: {
        ms: 2740,
        output: "Reports since 09:05 – mostly card payments and the app",
        tokens: 1120,
      },
    },
    {
      tool: "files",
      input: {
        path: "exports/failed-payments-last-15-min.csv",
      },
      plan: {
        ms: 1260,
        output: "10 rows – Commerzbank 9, ING 1",
        tokens: 410,
      },
    },
    {
      tool: "notion",
      input: {
        query: "reply template issuer outage",
        top_k: 2,
      },
      plan: {
        ms: 1840,
        output: "1 article – When the customer's bank is down",
        tokens: 760,
      },
    },
    {
      tool: "stripe",
      input: {
        payment_id: "pi_3QK9a7L2eZvKYlo2D4",
      },
      plan: {
        ms: 1310,
        tokens: 50,
        error: "429 – Rate limited, try again in 20s",
      },
    },
    {
      tool: "stripe",
      input: {
        payment_id: "pi_3QK9a7L2eZvKYlo2D4",
      },
      plan: {
        ms: 1660,
        output: "Declined by the issuer – do_not_honor · Commerzbank",
        tokens: 400,
      },
    },
    {
      tool: "linear",
      input: {
        title: "Pause card retries for Commerzbank until they recover",
        team: "Payments",
        priority: "High",
      },
      plan: {
        ms: 1920,
        output: "LIN-483 created and assigned to Payments",
        tokens: 140,
      },
    },
    {
      tool: "slack",
      input: {
        channel: "#ops",
        text: "Update: still only Commerzbank (93% of failures). Their status page is down too – watching.",
      },
      plan: {
        ms: 580,
        output: "Posted to #ops",
        tokens: 40,
      },
    },
    {
      tool: "web",
      input: {
        query: "commerzbank störung kartenzahlung",
      },
      plan: {
        ms: 3060,
        output: "5 results – Commerzbank confirms a fault with card payments",
        tokens: 1580,
      },
    },
  ],
  Ce = 5e3,
  I = 240,
  we = 110,
  Te = 26,
  Ee = 112,
  De = 156,
  Oe = (e, t, n) => Math.min(n, Math.max(t, e)),
  L = "@agent",
  R = "@ghost",
  ke = (e) => {
    let t = new Map(),
      n = [],
      r = e.length > 1 ? e.slice(0, Math.ceil(e.length / 2)) : [],
      i = e.length > 1 ? e.slice(r.length) : e,
      a = (e) => (e ? (e - 1) * De + we : 0),
      o = Math.max(we, a(r.length), a(i.length)),
      s = r.length ? 352 : 0,
      c = Math.round((o - we) / 2);
    t.set(L, {
      x: s,
      y: c,
    });
    let l = c + we / 2,
      u = (e, r, i) => {
        let c = Math.round((o - a(e.length)) / 2);
        e.forEach((e, a) => {
          let o = c + a * De;
          t.set(e, {
            x: r,
            y: o,
          });
          let u = i > 0 ? s + I : s,
            d = i > 0 ? r : r + I,
            f = o + we / 2,
            p = Math.abs(d - u) * 0.5;
          n.push({
            id: `${L}>${e}`,
            to: e,
            d: `M${u} ${l}C${u + i * p} ${l} ${d - i * p} ${f} ${d} ${f}`,
            dot: [u, l],
          });
        });
      };
    return (
      u(r, 0, -1),
      u(i, s + I + Ee, 1),
      {
        pos: t,
        links: n,
        w: i.length ? s + 480 + Ee : s + I,
        h: o,
      }
    );
  },
  z = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }),
  B = (e) => {
    let t = Number.isFinite(e) ? Math.max(0, e) : 0;
    return t >= 999950
      ? `${(t / 1e6).toFixed(1)}M`
      : t >= 999.5 /* upstream: 1e3, which printed 999.6 as "1000" */
        ? `${(t / 1e3).toFixed(1)}K`
        : `${Math.round(t)}`;
  },
  V = (e) => {
    if (!Number.isFinite(e) || e < 0) return "–";
    /* round before picking the unit (upstream printed "1000ms" and "10.0s") */
    if (e < 999.5) return `${Math.round(e)}ms`;
    if (e < 9950) return `${(e / 1e3).toFixed(1)}s`;
    let t = Math.round(e / 1e3);
    if (t < 60) return `${t}s`;
    let n = Math.floor(t / 60);
    if (n < 60) return `${n}m ${String(t % 60).padStart(2, "0")}s`;
    let r = Math.floor(n / 60);
    return r < 24
      ? `${r}h ${String(n % 60).padStart(2, "0")}m`
      : `${Math.floor(r / 24)}d ${r % 24}h`;
  },
  H = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }),
  Ae = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }),
  je = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }),
  Me = (e) => new Date(new Date(e).setHours(0, 0, 0, 0)).getTime(),
  Ne = (e, t) =>
    Number.isFinite(e)
      ? e >= Me(t)
        ? H.format(e)
        : `${je.format(e)} · ${Ae.format(e)}`
      : "–",
  Pe = (e, t) => {
    let n = Math.max(0, Math.round((t - e) / 1e3));
    return n < 5
      ? "just now"
      : n < 60
        ? `${n}s ago`
        : n < 3600
          ? `${Math.floor(n / 60)}m ago`
          : n < 86400
            ? `${Math.floor(n / 3600)}h ago`
            : `${Math.floor(n / 86400)}d ago`;
  },
  Fe = (e) =>
    Object.entries(e ?? {})
      .map(
        ([e, t]) =>
          `${e}=${typeof t == "string" ? JSON.stringify(t.replace(/\s+/g, " ")) : String(t)}`,
      )
      .join("  "),
  Ie = (e) => Array.from(e.trim())[0]?.toUpperCase() ?? "",
  Le = () =>
    typeof window < "u" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  Re = (e, t) =>
    e.ms === undefined
      ? e.status === "running"
        ? Math.max(0, t - e.at)
        : undefined
      : e.ms,
  ze = (e, t) => {
    let n = Re(e, t);
    return n === undefined
      ? "–"
      : e.ms === undefined
        ? V(Math.floor(n / 1e3) * 1e3).replace(/^0ms$/, "0s")
        : V(n);
  },
  Be = [
    {
      id: "today",
      label: "Today",
      short: "today",
    },
    {
      id: "7d",
      label: "Last 7 days",
      short: "in the last 7 days",
    },
    {
      id: "30d",
      label: "Last 30 days",
      short: "in the last 30 days",
    },
  ],
  Ve = (e, t) => (e === "today" ? Me(t) : t - (e === "7d" ? 7 : 30) * 24 * ye),
  He = (e) => {
    let t = e.filter(
        (e) =>
          e.ms !== undefined && (e.status === "done" || e.status === "failed"),
      ),
      n = e.reduce((e, t) => (!e || t.at > e.at ? t : e), undefined);
    return {
      calls: e.length,
      failed: e.filter((e) => e.status === "failed").length,
      avg: t.length
        ? t.reduce((e, t) => e + (t.ms ?? 0), 0) / t.length
        : undefined,
      tokens: e.reduce((e, t) => e + (t.tokens ?? 0), 0),
      last: n,
      running: e.some((e) => e.status === "running"),
      waiting: e.some((e) => e.status === "waiting"),
    };
  },
  U = (e, t, n = `${t}s`) => `${z.format(e)} ${e === 1 ? t : n}`,
  ToolLogo = ({ tool: e, size: t }) =>
    e.logo ? (
      <span
        className="ui-atc-logo"
        style={{
          width: t,
          height: t,
        }}
      >
        {e.logo}
      </span>
    ) : e.icon ? (
      <Icon icon={e.icon} size={t} />
    ) : (
      <Icon icon={ToolsIcon} size={t} />
    ),
  TOOL_STATE = {
    running: "Calling",
    waiting: "Needs you",
    failed: "Failed",
    idle: "Ready",
    off: "Paused",
  },
  AGENT_STATE = {
    running: "Working",
    waiting: "Needs you",
    idle: "Idle",
    paused: "Paused",
  },
  CALL_STATUS = {
    running: "Running",
    waiting: "Needs you",
    done: "Done",
    failed: "Failed",
    rejected: "Rejected",
  },
  MODE_LABEL = {
    auto: "Allowed",
    ask: "Ask first",
    off: "Paused",
  },
  Ue = (e) => e.mode ?? "auto",
  We = (e, t) =>
    Ue(e) === "off"
      ? "off"
      : t.waiting
        ? "waiting"
        : t.running
          ? "running"
          : t.last?.status === "failed"
            ? "failed"
            : "idle",
  Spin = () => <Spinner className="ui-atc-spin" />,
  StatusGlyph = ({ status: e }) =>
    e === "running" ? (
      <Spin />
    ) : e === "done" ? (
      <Icon icon={Tick02Icon} size={11} stroke={2.4} />
    ) : e === "failed" ? (
      <Icon icon={Alert02Icon} size={11} stroke={2.2} />
    ) : e === "waiting" ? (
      <Icon icon={Clock01Icon} size={11} stroke={2.2} />
    ) : e === "off" || e === "rejected" || e === "paused" ? (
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
  StatusChip = ({ status: e, label: t }) => (
    <span className="ui-atc-chip" data-status={e}>
      <StatusGlyph status={e} />
      <span className="ui-atc-chip__label">{t}</span>
    </span>
  ),
  qe = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  Je = (e) => {
    let t = 0;
    for (let n of e) t = (t * 31 + n.charCodeAt(0)) >>> 0;
    for (let e = 0; e < 64; e++) {
      let n = (t >> (e % 26)) & 63,
        r = [0, 1, 2].flatMap((e) => {
          let t = (n >> (e * 2)) & 1;
          return [t, (n >> (e * 2 + 1)) & 1, t];
        });
      if (r.filter(Boolean).length >= 5) return r;
      t = (t * 1103515245 + 12345) >>> 0;
    }
    return [1, 0, 1, 0, 1, 0, 1, 0, 1];
  };
function AgentMark({ id: e, busy: t }) {
  return (
    <span
      className="ui-atc-agent-mark"
      data-busy={t || undefined}
      aria-hidden="true"
    >
      {Je(e).map((e, t) => (
        <i
          data-on={e ? "" : undefined}
          style={{
            animationDelay: `${qe[t]}ms`,
          }}
          key={t}
        />
      ))}
    </span>
  );
}
function MakerLogo({ maker: e, name: t }) {
  let n = "ui-atc-g" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return e === "anthropic" ? (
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
                d={`M${8 + Math.cos(n) * 1.6} ${8 + Math.sin(n) * 1.6}L${8 + Math.cos(n) * r} ${8 + Math.sin(n) * r}`}
                key={t}
              />
            );
          },
        )}
      </g>
    </svg>
  ) : e === "openai" ? (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="ui-atc-mark-ink"
    >
      {[0, 60, 120, 180, 240, 300].map((e) => (
        <rect
          x="6.1"
          y="1.7"
          width="3.8"
          height="7.2"
          rx="1.9"
          stroke="currentColor"
          strokeWidth="1.15"
          transform={`rotate(${e} 8 8)`}
          key={e}
        />
      ))}
    </svg>
  ) : e === "google" ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient
          id={n}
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
        fill={`url(#${n})`}
        d="M12 0q0 2.49.96 4.68.93 2.19 2.55 3.81a12.3 12.3 0 0 0 3.81 2.58Q21.51 12 24 12q-2.49 0-4.68.96-2.19.93-3.81 2.55t-2.55 3.81Q12 21.51 12 24q0-2.49-.93-4.68a12.3 12.3 0 0 0-2.58-3.81 12.3 12.3 0 0 0-3.81-2.55Q2.49 12 0 12q2.49 0 4.68-.93a12.3 12.3 0 0 0 3.81-2.58 12.3 12.3 0 0 0 2.58-3.81Q12 2.49 12 0"
      />
    </svg>
  ) : (
    <span className="ui-atc-mark-text">{Ie(t) || "A"}</span>
  );
}
var Xe = (e) => {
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
  Ze = (e) =>
    e instanceof HTMLElement &&
    !!e.closest("input, textarea, select, [contenteditable], .ui-as-popover"),
  Qe = (e, t) => {
    let n = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!n && e.key !== "Home" && e.key !== "End") return false;
    let r = [...e.currentTarget.querySelectorAll(t)],
      i = r.indexOf(document.activeElement),
      a =
        e.key === "Home"
          ? r[0]
          : e.key === "End"
            ? r[r.length - 1]
            : r[Oe(i + n, 0, r.length - 1)];
    return a ? (e.preventDefault(), a.focus(), true) : false;
  };
function AgentToolCallsScreen({
  workspace: e = "Northwind",
  agent: t = sampleAgent,
  tools: n = sampleTools,
  calls: r = sampleCalls,
  now: i = SAMPLE_NOW,
  live: a = true,
  defaultRange: o = "today",
  onSelect: s,
  onResolve: l,
  onModeChange: u,
  onDisconnect: d,
  onConnect: f,
  catalog: p = toolCatalog,
  onAddTool: m,
  onPause: h,
  loading: v = false,
  empty: te = false,
  layout: ne = "org",
  ...y
}) {
  let b = ne !== "canvas",
    x = te && !v,
    [S, C] = useState(() => (x ? [] : n)),
    [w, T] = useState(() => (x ? [] : r)),
    [E, ie] = useState(i),
    [D, se] = useState(!a),
    [O, ce] = useState(o),
    [k, le] = useState({
      x: 80,
      y: 80,
      k: 1,
    }),
    me = useRef(k);
  me.current = k;
  let [M, N] = useState({
      w: 0,
      h: 0,
      root: 0,
    }),
    [P, ye] = useState(false),
    [F, Ee] = useState(false),
    [De, z] = useState(false),
    [B, V] = useState(null),
    [H, Ae] = useState(null),
    [je, Me] = useState(320),
    [Ne, Pe] = useState(false),
    [Fe, Ie] = useState(false),
    [Le, Re] = useState("Tool calls"),
    [ze, U] = useToast(),
    W = useRef(null),
    G = useRef(null),
    K = useRef(null),
    q = useRef(null),
    J = useRef(new Map()),
    Ge = useRef(false),
    Ke = useRef(""),
    Y = useRef(false),
    qe = useRef(false),
    Je = useRef(null),
    X = useRef(new Map(r === sampleCalls ? Object.entries(sampleResults) : [])),
    Ye = useRef(i + Ce),
    Xe = useRef(0),
    Qe = useRef(0),
    $e = useRef(w);
  $e.current = w;
  let it = useRef(S);
  it.current = S;
  let ot = () => {
      (C(x ? [] : n),
        T(x ? [] : r),
        ie(i),
        (Ye.current = i + Ce),
        Ae(null),
        V(null));
    },
    [st, ct] = useState(x);
  st !== x && (ct(x), ot());
  let lt = useRef(v);
  (useEffect(() => {
    (lt.current && !v && ot(), (lt.current = v));
  }),
    useEffect(() => {
      if (D || v || !a) return;
      let e = window.setInterval(() => ie((e) => e + 1e3), 1e3);
      return () => window.clearInterval(e);
    }, [D, v, a]),
    useEffect(() => {
      if (D || v || x) return;
      let e = $e.current,
        t = false,
        n = e.map((e) => {
          let n = X.current.get(e.id);
          return e.status !== "running" || !n || E < e.at + n.ms
            ? e
            : ((t = true),
              X.current.delete(e.id),
              {
                ...e,
                status: n.error ? "failed" : "done",
                ms: n.ms,
                output: n.output,
                error: n.error,
                tokens: n.tokens,
              });
        });
      if (
        r === sampleCalls &&
        E >= Ye.current &&
        !n.some((e) => e.status === "running")
      ) {
        Ye.current = E + Ce;
        let e = upcomingCalls[Xe.current % upcomingCalls.length];
        Xe.current += 1;
        let r = it.current.find((t) => t.id === e.tool);
        if (r && Ue(r) !== "off") {
          let i = `live-${++Qe.current}`;
          (X.current.set(i, e.plan),
            (n = [
              {
                id: i,
                tool: e.tool,
                at: E,
                status: Ue(r) === "ask" ? "waiting" : "running",
                input: e.input,
                run: SAMPLE_RUN,
              },
              ...n,
            ].slice(0, 400)),
            (t = true));
        }
      }
      t && T(n);
    }, [E]));
  let ft = v && !S.length ? sampleTools : S,
    pt = useMemo(() => (x ? [R] : ft.map((e) => e.id)), [x, ft]),
    { pos: Z, links: ht, w: gt, h: vt } = useMemo(() => ke(pt), [pt]),
    yt = useMemo(() => new Map(S.map((e) => [e.id, e])), [S]),
    Q = useMemo(() => {
      let e = Ve(O, E);
      return w.filter(
        (t) => t.at >= e || t.status === "running" || t.status === "waiting",
      );
    }, [w, O, E]),
    bt = useMemo(() => {
      let e = new Map();
      for (let t of S) e.set(t.id, He(Q.filter((e) => e.tool === t.id)));
      return e;
    }, [S, Q]),
    xt = useMemo(() => He(Q), [Q]),
    St = D
      ? "paused"
      : xt.waiting
        ? "waiting"
        : xt.running
          ? "running"
          : "idle",
    wt = [L, ...(x ? [] : S.map((e) => e.id))];
  useLayoutEffect(() => {
    let e = W.current,
      t = G.current;
    if (!e) return;
    let n = () => {
      let n = e.offsetWidth < 640;
      (n !== Y.current &&
        ((Y.current = n), ye(n), n && Me((e) => Math.min(e, 240))),
        N({
          w: t?.offsetWidth ?? 0,
          h: t?.offsetHeight ?? 0,
          root: e.offsetHeight,
        }));
    };
    n();
    let r = new ResizeObserver(n);
    return (r.observe(e), t && r.observe(t), () => r.disconnect());
  }, []);
  let Tt = () => {
      let e = G.current;
      return (e && e.getBoundingClientRect().width / e.offsetWidth) || 1;
    },
    Et = (e, t) => {
      let n = G.current?.getBoundingClientRect(),
        r = Tt();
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
    Ot = (e) =>
      requestAnimationFrame(() =>
        W.current?.querySelector(`[data-node="${CSS.escape(e)}"]`)?.focus({
          preventScroll: true,
        }),
      ),
    Nt = (e = false, t = !!H) => {
      let n = G.current?.offsetWidth ?? M.w,
        r = G.current?.offsetHeight ?? M.h;
      if (!n || !r || !gt) return;
      let i = !P && t ? 408 : 16,
        a = Math.max(80, n - 16 - i - 32),
        o = Math.max(80, r - 64 - 64),
        s = gt,
        c = vt + Te,
        l = Oe(Math.min(a / s, o / c), e ? (P ? 0.45 : 0.6) : 0.25, 1),
        u = s * l > a,
        d = c * l > o,
        f = Z.get(L) ?? {
          x: 0,
          y: 0,
        };
      le({
        x: u ? 32 + a / 2 - (f.x + I / 2) * l : 32 + (a - s * l) / 2,
        y: d ? 64 + o / 2 - (f.y + we / 2) * l : 64 + (o - c * l) / 2 + Te * l,
        k: l,
      });
    };
  useLayoutEffect(() => {
    if (!M.w || !gt) return;
    let e = `${gt}x${vt}`;
    Ke.current !== e && ((Ke.current = e), Nt(true));
  });
  let Pt = (e, t) =>
      le((n) => {
        let r = Oe(n.k * t, 0.25, 2);
        return {
          k: r,
          x: e.x - (e.x - n.x) * (r / n.k),
          y: e.y - (e.y - n.y) * (r / n.k),
        };
      }),
    Ft = (e) =>
      Pt(
        {
          x: M.w / 2,
          y: M.h / 2,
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
          Pt(
            {
              x: (t.clientX - n.left) / r,
              y: (t.clientY - n.top) / r,
            },
            Math.exp(-t.deltaY * 0.01),
          );
          return;
        }
        let n = document.scrollingElement;
        (!Ge.current && n && n.scrollHeight > n.clientHeight + 1) ||
          (t.preventDefault(),
          le((e) => ({
            ...e,
            x: e.x - t.deltaX,
            y: e.y - t.deltaY,
          })));
      },
      n = () => (Ge.current = false);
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
  let It = (e, t = !!H, n = false) => {
      if (b) return;
      let r = Z.get(e);
      if (!r) return;
      let i = me.current,
        a = r.x * i.k + i.x,
        o = (r.y - Te) * i.k + i.y,
        s = M.w - (!P && t ? 416 : 20),
        c = i.x,
        l = i.y;
      (a < 20 ? (c += 20 - a) : a + I * i.k > s && (c -= a + I * i.k - s),
        o < 60
          ? (l += 60 - o)
          : o + 136 * i.k > M.h - 64 && (l -= o + 136 * i.k - (M.h - 64)),
        (c !== i.x || l !== i.y) &&
          (n && (z(true), window.setTimeout(() => z(false), 650)),
          le({
            ...i,
            x: c,
            y: l,
          })));
    },
    Lt = (e, t = false) => {
      let n = document.activeElement;
      (n instanceof HTMLElement &&
        n !== document.body &&
        !K.current?.contains(n) &&
        (Je.current = n),
        Ae(e));
      let r =
        e.kind === "agent"
          ? L
          : e.kind === "tool"
            ? e.id
            : w.find((t) => t.id === e.id)?.tool;
      (r && V(r), (qe.current = t || P), s?.(e), r && It(r, true, true));
    },
    Rt = (e, n = false) => {
      if (e === R) return Ut();
      let r =
        e === L
          ? {
              kind: "agent",
              id: t.id,
            }
          : {
              kind: "tool",
              id: e,
            };
      if (H && H.kind === r.kind && H.id === r.id) return zt();
      Lt(r, n);
    },
    zt = () => {
      let e = H,
        t = !!K.current?.contains(document.activeElement),
        n = Je.current;
      ((Je.current = null),
        Ae(null),
        s?.(null),
        e &&
          (t || P) &&
          (n?.isConnected
            ? requestAnimationFrame(() =>
                n.focus({
                  preventScroll: true,
                }),
              )
            : Ot(B ?? L)));
    };
  (useEffect(() => {
    (H &&
      qe.current &&
      K.current?.focus({
        preventScroll: true,
      }),
      (qe.current = false));
  }, [H]),
    useEffect(() => {
      let e = (e) => {
        if (!(
          e.key !== "Escape" ||
          e.defaultPrevented ||
          document.querySelector(".ui-as-cmd, .ui-as-popover")
        )) {
          if (Bt) {
            (e.preventDefault(), Wt());
            return;
          }
          H && (e.preventDefault(), zt());
        }
      };
      return (
        document.addEventListener("keydown", e),
        () => document.removeEventListener("keydown", e)
      );
    }));
  let [Bt, Vt] = useState(false),
    Ht = useRef(null),
    Ut = () => {
      (m?.(),
        (Ht.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null),
        Vt(true));
    },
    Wt = () => {
      Vt(false);
      let e = Ht.current;
      e?.isConnected &&
        requestAnimationFrame(() =>
          e.focus({
            preventScroll: true,
          }),
        );
    },
    Gt = (e) => {
      (f?.(e),
        Zt((t) => t.filter((t) => t.id !== e.id)),
        C((t) =>
          t.some((t) => t.id === e.id)
            ? t
            : [
                ...t,
                {
                  ...e,
                  mode: e.mode === "off" ? "auto" : e.mode,
                },
              ],
        ),
        U(`${e.name} connected – ${t.name} can use it now`));
    },
    Kt = () => {
      (h?.(!D),
        se((e) => !e),
        U(
          D
            ? `${t.name} works again`
            : `${t.name} paused – it finishes the call it's on`,
        ));
    },
    qt = (e, t) => {
      (l?.(e, t),
        t === "approve" &&
          !X.current.has(e.id) &&
          X.current.set(e.id, {
            ms: 900,
            output: "Done",
            tokens: 40,
          }),
        T((n) =>
          n.map((n) =>
            n.id === e.id
              ? t === "approve"
                ? {
                    ...n,
                    status: "running",
                    at: E,
                  }
                : {
                    ...n,
                    status: "rejected",
                  }
              : n,
          ),
        ),
        U(
          t === "approve"
            ? `${yt.get(e.tool)?.name ?? "The call"} runs`
            : "Call rejected – the agent hears why",
        ));
    },
    Jt = (e) => {
      let t = `retry-${++Qe.current}`;
      (X.current.set(t, {
        ms: 1400,
        output: "Went through on the retry",
        tokens: e.tokens || 120,
      }),
        T((n) => [
          {
            ...e,
            id: t,
            at: E,
            status: "running",
            ms: undefined,
            output: undefined,
            error: undefined,
            tokens: undefined,
          },
          ...n,
        ]),
        U(`${yt.get(e.tool)?.name ?? "The call"} runs again`));
    },
    Yt = () => {
      (Pe(false),
        Re("Tool calls"),
        requestAnimationFrame(() =>
          W.current
            ?.querySelector('.ui-atc-table tbody tr[tabindex="0"]')
            ?.focus(),
        ));
    },
    [Xt, Zt] = useState([]),
    Qt = (e) => {
      (d?.(e),
        Zt((t) => [...t.filter((t) => t.id !== e.id), e]),
        C((t) => t.filter((t) => t.id !== e.id)),
        H?.kind === "tool" && H.id === e.id && (Ae(null), s?.(null)),
        U(`${e.name} disconnected – its calls stay in the table`));
    },
    $t = (e, n) => {
      (u?.(e, n),
        C((t) =>
          t.map((t) =>
            t.id === e.id
              ? {
                  ...t,
                  mode: n,
                }
              : t,
          ),
        ),
        U(
          n === "off"
            ? `${t.name} can't use ${e.name} for now`
            : n === "ask"
              ? `${e.name} waits for your OK on each call`
              : `${t.name} may use ${e.name} again`,
        ));
    },
    en = (e) => {
      Ge.current = true;
      let t = e.target;
      if (t.closest("button, input, textarea")) return;
      let n = Et(e.clientX, e.clientY);
      if (
        (J.current.set(e.pointerId, n),
        e.currentTarget.setPointerCapture(e.pointerId),
        J.current.size === 2)
      ) {
        let [e, t] = [...J.current.values()];
        q.current = {
          type: "pinch",
          d: Math.hypot(e.x - t.x, e.y - t.y) || 1,
          mx: (e.x + t.x) / 2,
          my: (e.y + t.y) / 2,
          view: me.current,
        };
        return;
      }
      if (e.button !== 0 && e.button !== 1) return;
      let r = t.closest("[data-node]")?.dataset.node;
      q.current = {
        type: "pan",
        sx: e.clientX,
        sy: e.clientY,
        view: me.current,
        moved: false,
        card: r,
      };
    },
    tn = (e) => {
      J.current.has(e.pointerId) &&
        J.current.set(e.pointerId, Et(e.clientX, e.clientY));
      let t = q.current;
      if (!t) return;
      if (t.type === "pinch") {
        let [e, n] = [...J.current.values()];
        if (!e || !n) return;
        let r = Oe(
            (t.view.k * Math.hypot(e.x - n.x, e.y - n.y)) / t.d,
            0.25,
            2,
          ),
          i = (e.x + n.x) / 2,
          a = (e.y + n.y) / 2;
        le({
          k: r,
          x: i - (t.mx - t.view.x) * (r / t.view.k),
          y: a - (t.my - t.view.y) * (r / t.view.k),
        });
        return;
      }
      let n = Tt(),
        r = (e.clientX - t.sx) / n,
        i = (e.clientY - t.sy) / n;
      (!t.moved && Math.hypot(r, i) < 4) ||
        ((t.moved = true),
        Ee(true),
        le({
          ...t.view,
          x: t.view.x + r,
          y: t.view.y + i,
        }));
    },
    nn = (e) => {
      J.current.delete(e.pointerId);
      let t = q.current;
      if (((q.current = null), Ee(false), t?.type === "pinch")) {
        let e = [...J.current.entries()][0];
        e && J.current.delete(e[0]);
        return;
      }
      t &&
        !t.moved &&
        e.type !== "pointercancel" &&
        (t.card ? Rt(t.card) : H && zt());
    },
    rn = x ? [L, R] : wt,
    an = B && rn.includes(B) ? B : L,
    on = (e, t, n = Z) => {
      if (t === "Home") return rn[0];
      if (t === "End") return rn[rn.length - 1];
      let r = n.get(e);
      if (!r) return;
      let i = {
        ArrowDown: [0, 1],
        ArrowUp: [0, -1],
        ArrowRight: [1, 0],
        ArrowLeft: [-1, 0],
      }[t];
      if (!i) return;
      let a = null;
      for (let [t, o] of n) {
        if (t === e) continue;
        let n = o.x - r.x,
          s = o.y - r.y,
          c = n * i[0] + s * i[1],
          l = Math.abs(n * i[1] + s * i[0]);
        if (c <= 4) continue;
        let u = c + l * 2.2;
        (!a || u < a.score) &&
          (a = {
            id: t,
            score: u,
          });
      }
      return a?.id;
    },
    sn = () => {
      let e = new Map();
      return (
        W.current
          ?.querySelectorAll(".ui-atc-compact [data-node]")
          .forEach((t) => {
            let n = t.getBoundingClientRect();
            e.set(t.dataset.node, {
              x: n.left,
              y: n.top,
            });
          }),
        e
      );
    },
    cn = (e, t) => {
      if (e.target !== e.currentTarget || e.altKey) return;
      let n = e.key;
      if (n === "Enter" || n === " ") (e.preventDefault(), Rt(t, true));
      else if (n.startsWith("Arrow") || n === "Home" || n === "End") {
        e.preventDefault();
        let r = on(t, n, b ? sn() : Z);
        r && (V(r), Ot(r), H && H.kind !== "call" && r !== R && Rt(r));
      }
    },
    ln = (e) => {
      if (
        Ze(e.target) ||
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
        le((e) => ({
          ...e,
          x: e.x + n[0] * t,
          y: e.y + n[1] * t,
        }));
        return;
      }
      if (t === "+" || t === "=") Ft(1.2);
      else if (t === "-") Ft(1 / 1.2);
      else if (t === "!" || (t === "1" && e.shiftKey)) Nt();
      else return;
      e.preventDefault();
    },
    un = () => {
      if (v) return;
      let e = S.filter((e) => {
        let t = bt.get(e.id);
        return t?.running || t?.waiting;
      });
      if (!e.length) return U("No tool is being called");
      let t = e[(e.findIndex((e) => e.id === B) + 1) % e.length];
      (V(t.id), It(t.id, !!H, true), Ot(t.id));
    },
    $ = H?.kind === "tool" ? yt.get(H.id) : undefined,
    dn = H?.kind === "call" ? w.find((e) => e.id === H.id) : undefined,
    fn = new Map([...Xt.map((e) => [e.id, e]), ...yt]),
    pn = $?.id ?? dn?.tool,
    mn = pn ? new Set([L, pn]) : null,
    hn = P && !!H,
    gn = b
      ? Math.max(180, Math.round(M.root / 2))
      : Math.max(180, M.root - 220),
    _n = Ne ? 44 : M.root ? Math.min(je, gn) : je,
    vn = Be.find((e) => e.id === O),
    yn = useMemo(
      () =>
        Q.filter(
          (e) =>
            (Le !== "Failed" || e.status === "failed") &&
            (!$ || e.tool === $.id),
        ).sort((e, t) => t.at - e.at),
      [Q, Le, $],
    );
  return (
    <AppShell
      active="Agents"
      nav={toolCallsNav}
      groups={toolCallsGroups}
      workspace={e}
      workspaceMeta="Team · 12 members"
      sideCards={false}
      {...y}
    >
      <div
        ref={W}
        className="ui-atc"
        data-narrow={P || undefined}
        data-resizing={Fe || undefined}
        data-paused={D || undefined}
        data-layout={ne}
        data-open={(b && H && !P) || undefined}
        style={{
          "--run-h": `${_n}px`,
        }}
        onKeyDown={ln}
      >
        <div className="ui-atc__area" data-panel={(H && !P) || undefined}>
          <div className="ui-atc-top">
            <Crumbs
              agent={t.name}
              range={O}
              live={!D && !v && !x}
              onRange={ce}
              onPick={U}
            />
            <div
              className="ui-atc-controls"
              role="group"
              aria-label="Agent controls"
            >
              <button
                type="button"
                className="ui-atc-btn"
                aria-label="Connect tool"
                title="Connect tool"
                onClick={Ut}
              >
                <Icon icon={PlusSignIcon} size={14} />
                <span>Connect tool</span>
              </button>
              {D ? (
                <button
                  type="button"
                  className="ui-atc-btn ui-atc-btn--start"
                  aria-label="Resume"
                  title="Resume"
                  onClick={Kt}
                >
                  <Icon icon={PlayIcon} size={14} />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="ui-atc-btn"
                  aria-label="Pause agent"
                  title="Pause agent"
                  onClick={Kt}
                >
                  <Icon icon={PauseIcon} size={14} />
                  <span>Pause agent</span>
                </button>
              )}
            </div>
          </div>
          {b ? (
            <Board
              variant={ne === "org" ? "org" : "sides"}
              agent={t}
              agentState={St}
              tools={S}
              loadingTools={v ? ft : null}
              statsBy={bt}
              all={xt}
              rangeLabel={vn.short}
              empty={x}
              paused={D}
              narrow={P}
              agentOpen={H?.kind === "agent"}
              keptTool={pn}
              tabCard={an}
              onOpen={(e) => Rt(e)}
              onKey={cn}
              onFocus={V}
            />
          ) : (
            <>
              <div
                ref={G}
                className="ui-atc-vp"
                tabIndex={-1}
                role="group"
                aria-label={`${t.name} and its tools`}
                aria-roledescription="canvas"
                data-panning={F || undefined}
                data-follow={De || undefined}
                style={{
                  backgroundSize: `${jt(k.k)}px ${jt(k.k)}px`,
                  backgroundPosition: `${k.x}px ${k.y}px`,
                }}
                onPointerDown={en}
                onPointerMove={tn}
                onPointerUp={nn}
                onPointerCancel={nn}
                onScroll={(e) => {
                  ((e.currentTarget.scrollLeft = 0),
                    (e.currentTarget.scrollTop = 0));
                }}
              >
                <div
                  className="ui-atc-world"
                  style={{
                    transform: `translate(${k.x}px, ${k.y}px) scale(${k.k})`,
                  }}
                >
                  {v ? (
                    <>
                      <Links
                        links={ht}
                        state={() => "off"}
                        kept={null}
                        paused
                        part="lines"
                        still
                      />
                      <Loading
                        label="Loading the agent's tools"
                        className="ui-atc-cards"
                      >
                        {[L, ...pt].map((e, t) => {
                          let n = Z.get(e);
                          return n ? (
                            <CardSkeleton x={n.x} y={n.y} seed={t} key={e} />
                          ) : null;
                        })}
                      </Loading>
                      <Links
                        links={ht}
                        state={() => "off"}
                        kept={null}
                        paused
                        part="dots"
                        still
                      />
                    </>
                  ) : (
                    <>
                      <Links
                        links={ht}
                        state={(e) =>
                          e === R ? "off" : We(yt.get(e), bt.get(e))
                        }
                        kept={mn}
                        paused={D}
                        part="lines"
                      />
                      <div
                        role="list"
                        aria-label="Agent and tools"
                        className="ui-atc-cards"
                      >
                        <AgentCard
                          agent={t}
                          state={St}
                          tools={S.length}
                          stats={xt}
                          rangeLabel={vn.short}
                          {...Z.get(L)}
                          selected={H?.kind === "agent"}
                          tabStop={an === L}
                          onKeyDown={(e) => cn(e, L)}
                          onFocus={(e) => {
                            (V(L), e && It(L));
                          }}
                        />
                        {x ? (
                          <GhostCard
                            {...Z.get(R)}
                            tabStop={an === R}
                            onKeyDown={(e) => cn(e, R)}
                            onFocus={() => V(R)}
                          />
                        ) : (
                          S.map((e, t) => {
                            let n = Z.get(e.id),
                              r = bt.get(e.id);
                            return !n || !r ? null : (
                              <ToolCard
                                tool={e}
                                stats={r}
                                state={We(e, r)}
                                x={n.x}
                                y={n.y}
                                index={t}
                                count={S.length}
                                selected={pn === e.id}
                                faded={!!mn && !mn.has(e.id)}
                                tabStop={an === e.id}
                                onKeyDown={(t) => cn(t, e.id)}
                                onFocus={(t) => {
                                  (V(e.id), t && It(e.id));
                                }}
                                key={e.id}
                              />
                            );
                          })
                        )}
                      </div>
                      <Links
                        links={ht}
                        state={(e) =>
                          e === R ? "off" : We(yt.get(e), bt.get(e))
                        }
                        kept={mn}
                        paused={D}
                        part="dots"
                      />
                    </>
                  )}
                </div>
              </div>
              <ZoomToolbar
                zoom={k.k}
                onLocate={un}
                onFit={() => Nt()}
                onZoom={Ft}
                onZoomReset={() =>
                  Pt(
                    {
                      x: M.w / 2,
                      y: M.h / 2,
                    },
                    1 / k.k,
                  )
                }
              />
            </>
          )}
          {ze}
        </div>
        <CallsDrawer
          height={_n}
          folded={Ne}
          maxHeight={gn}
          tab={Le}
          narrow={P}
          rows={yn}
          stats={xt}
          failed={Q.filter((e) => e.status === "failed").length}
          tools={fn}
          now={E}
          rangeText={vn.short}
          filter={$}
          openId={dn?.id ?? null}
          loading={v}
          empty={x}
          onTab={(e) => {
            (Re(e), Pe(false));
          }}
          onClearFilter={zt}
          onFold={() => Pe((e) => !e)}
          onResize={Me}
          onResizing={Ie}
          onPick={(e) =>
            Lt({
              kind: "call",
              id: e,
            })
          }
          onAddTool={Ut}
        />
        {hn && <div className="ui-atc-scrim" aria-hidden="true" onClick={zt} />}
        {H?.kind === "agent" && (
          <AgentPanel
            panelRef={K}
            agent={t}
            state={St}
            stats={xt}
            tools={S}
            statsBy={bt}
            rangeText={vn.short}
            sheet={P}
            onPick={(e) =>
              Lt(
                {
                  kind: "tool",
                  id: e,
                },
                true,
              )
            }
            onAddTool={Ut}
            onClose={zt}
          />
        )}
        {$ && (
          <ToolPanel
            panelRef={K}
            tool={$}
            agentName={t.name}
            stats={bt.get($.id)}
            state={We($, bt.get($.id))}
            calls={Q.filter((e) => e.tool === $.id && e.status !== "waiting")
              .sort((e, t) => t.at - e.at)
              .slice(0, 5)}
            waiting={Q.filter((e) => e.tool === $.id && e.status === "waiting")}
            now={E}
            rangeText={vn.short}
            sheet={P}
            onMode={(e) => $t($, e)}
            onPick={(e) =>
              Lt(
                {
                  kind: "call",
                  id: e,
                },
                true,
              )
            }
            onResolve={qt}
            onRetry={Jt}
            onShowAll={Yt}
            onDisconnect={() => Qt($)}
            onClose={zt}
            key={$.id}
          />
        )}
        {Bt &&
          W.current?.closest(".ui-as-app") &&
          createPortal(
            <ToolPicker
              agent={t}
              tools={S}
              catalog={[...S, ...Xt, ...p].filter(
                (e, t, n) => n.findIndex((t) => t.id === e.id) === t,
              )}
              onConnect={Gt}
              onDisconnect={Qt}
              onClose={Wt}
            />,
            W.current.closest(".ui-as-app"),
          )}
        {dn && (
          <CallPanel
            panelRef={K}
            call={dn}
            tool={fn.get(dn.tool)}
            now={E}
            sheet={P}
            onTool={(e) =>
              Lt(
                {
                  kind: "tool",
                  id: e,
                },
                true,
              )
            }
            onResolve={qt}
            onCopy={(e) => {
              /* "Copied" only once the clipboard took it (upstream toasts even when the write fails) */
              navigator.clipboard
                ?.writeText(e)
                .then(() => U("Copied"))
                .catch(() => {});
            }}
            onClose={zt}
            key={dn.id}
          />
        )}
      </div>
    </AppShell>
  );
}
function Crumbs({ agent: e, range: t, live: n, onRange: r, onPick: i }) {
  let a =
      (e, t, n, r) =>
      ({ open: i, toggle: a }) => (
        <button
          type="button"
          className="ui-atc-crumb"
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
    o = [
      {
        label: e,
        description: n ? "Working now" : "Paused",
        icon: UserMultiple02Icon,
        checked: true,
      },
      {
        label: "Research agent",
        description: "5 tools · idle",
        icon: UserMultiple02Icon,
        onSelect: () => i("Open Research agent here"),
      },
      {
        label: "Support agent",
        description: "7 tools · idle",
        icon: UserMultiple02Icon,
        onSelect: () => i("Open Support agent here"),
      },
      {
        label: "Agent settings",
        icon: SettingsIcon,
        divider: true,
        onSelect: () => i("Open the agent's settings here"),
      },
    ],
    c = Be.map((e) => ({
      label: e.label,
      icon: Calendar03Icon,
      checked: e.id === t,
      onSelect: () => r(e.id),
    })),
    l = Be.find((e) => e.id === t).label;
  return (
    <nav className="ui-atc-path" aria-label="Agent and time range">
      <ShellMenu
        items={o}
        trigger={a(
          <span className="ui-atc-crumb__text" dir="auto">
            {e}
          </span>,
          e,
          `Agent ${e}`,
          n ? <span className="ui-atc-env">Live</span> : undefined,
        )}
      />
      <i aria-hidden="true">/</i>
      <ShellMenu
        items={c}
        trigger={a(
          <span className="ui-atc-crumb__text">{l}</span>,
          l,
          `Time range ${l}`,
        )}
      />
    </nav>
  );
}
function AgentCard({
  agent: e,
  state: t,
  tools: n,
  stats: r,
  rangeLabel: i,
  x: a,
  y: o,
  selected: s,
  tabStop: c,
  onKeyDown: l,
  onFocus: u,
}) {
  return (
    <div
      className="ui-atc-card ui-atc-card--agent"
      data-node={L}
      data-status={t}
      data-selected={s || undefined}
      style={{
        left: a,
        top: o,
      }}
      tabIndex={c ? 0 : -1}
      role="listitem"
      aria-label={`${e.name}, agent, ${AGENT_STATE[t]}, ${U(n, "tool")}, ${U(r.calls, "call")} ${i}`}
      aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
      onKeyDown={l}
      onFocus={(e) =>
        e.target === e.currentTarget &&
        u?.(e.currentTarget.matches(":focus-visible"))
      }
    >
      <span className="ui-atc-card__role" aria-hidden="true">
        Agent
      </span>
      <span className="ui-atc-card__head">
        <span className="ui-atc-mark" aria-hidden="true">
          <AgentMark id={e.id} busy={t === "running"} />
        </span>
        <b title={e.name} dir="auto">
          {e.name}
        </b>
        <StatusChip status={t} label={AGENT_STATE[t]} />
      </span>
      <span className="ui-atc-card__task" title={e.task} dir="auto">
        {e.task}
      </span>
      <span className="ui-atc-card__well">
        <span className="ui-atc-tool" aria-hidden="true">
          <MakerLogo maker={e.maker} name={e.model} />
        </span>
        <span className="ui-atc-card__model" title={`Model: ${e.model}`}>
          {e.model}
        </span>
        <span className="ui-atc-card__cost">
          <span className="ui-atc-num">{U(r.calls, "call")}</span>
        </span>
      </span>
    </div>
  );
}
function ToolCard({
  tool: e,
  stats: t,
  state: n,
  x: r,
  y: i,
  index: a,
  count: o,
  selected: s,
  faded: c,
  tabStop: l,
  onKeyDown: u,
  onFocus: d,
}) {
  let f = Ue(e);
  return (
    <div
      className="ui-atc-card"
      data-node={e.id}
      data-status={n}
      data-selected={s || undefined}
      data-faded={c || undefined}
      style={{
        left: r,
        top: i,
      }}
      tabIndex={l ? 0 : -1}
      role="listitem"
      aria-setsize={o + 1}
      aria-posinset={a + 2}
      aria-label={`${e.name}, ${e.source}, ${TOOL_STATE[n]}, ${MODE_LABEL[f]}, ${U(t.calls, "call")}${t.avg === undefined ? "" : `, ${V(t.avg)} on average`}`}
      aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
      onKeyDown={u}
      onFocus={(e) =>
        e.target === e.currentTarget &&
        d?.(e.currentTarget.matches(":focus-visible"))
      }
    >
      <span
        className="ui-atc-card__role"
        aria-hidden="true"
        title={e.source}
        dir="auto"
      >
        {e.source}
      </span>
      <span className="ui-atc-card__head">
        <span className="ui-atc-mark" aria-hidden="true">
          <ToolLogo tool={e} size={14} />
        </span>
        <b title={e.name} dir="auto">
          {e.name}
        </b>
        <StatusChip status={n} label={TOOL_STATE[n]} />
      </span>
      <span className="ui-atc-card__task" title={e.description} dir="auto">
        {e.description}
      </span>
      <span className="ui-atc-card__well">
        <span className="ui-atc-card__mode" data-mode={f}>
          {MODE_LABEL[f]}
        </span>
        <span className="ui-atc-card__fn" title={e.fn}>
          {e.fn}
        </span>
        <span className="ui-atc-card__cost">
          <span className="ui-atc-num">
            {t.calls ? U(t.calls, "call") : "No calls"}
          </span>
          {t.avg !== undefined && (
            <span className="ui-atc-card__time">
              {" · "}
              {V(t.avg)}
            </span>
          )}
        </span>
      </span>
    </div>
  );
}
function GhostCard({ x: e, y: t, tabStop: n, onKeyDown: r, onFocus: i }) {
  return (
    <div
      className="ui-atc-ghost"
      data-node={R}
      style={{
        left: e,
        top: t,
      }}
      tabIndex={n ? 0 : -1}
      role="listitem"
      aria-label="Connect a tool"
      onKeyDown={r}
      onFocus={i}
    >
      <span className="ui-atc-mark" aria-hidden="true">
        <Icon icon={Plug01Icon} size={14} />
      </span>
      <b>Connect a tool</b>
      <span>Search, a database, an API – whatever the agent should use.</span>
    </div>
  );
}
var roundedPath = (e, t = 8) => {
  let n = e.filter(
      (t, n) =>
        n === 0 ||
        Math.abs(t[0] - e[n - 1][0]) > 0.5 ||
        Math.abs(t[1] - e[n - 1][1]) > 0.5,
    ),
    r = `M${n[0][0]} ${n[0][1]}`;
  for (let e = 1; e < n.length - 1; e++) {
    let [i, a] = n[e - 1],
      [o, s] = n[e],
      [c, l] = n[e + 1],
      u = Math.hypot(o - i, s - a),
      d = Math.hypot(c - o, l - s),
      f = Math.min(t, u / 2, d / 2);
    r += `L${o - ((o - i) / u) * f} ${s - ((s - a) / u) * f}Q${o} ${s} ${o + ((c - o) / d) * f} ${s + ((l - s) / d) * f}`;
  }
  let i = n[n.length - 1];
  return `${r}L${i[0]} ${i[1]}`;
};
function Board({
  variant: e,
  agent: t,
  agentState: n,
  tools: r,
  loadingTools: i,
  statsBy: a,
  all: o,
  rangeLabel: s,
  empty: c,
  paused: u,
  narrow: d,
  agentOpen: f,
  keptTool: p,
  tabCard: m,
  onOpen: h,
  onKey: _,
  onFocus: ee,
}) {
  let v = useRef(null),
    [te, ne] = useState([]),
    y = i ? i.map((e) => e.id) : c ? [R] : r.map((e) => e.id),
    b = y.length > 1 ? y.slice(0, Math.ceil(y.length / 2)) : [],
    x = y.slice(b.length),
    C = p ? new Set([L, p]) : null,
    w = new Map(r.map((e) => [e.id, e])),
    T = (e) => {
      let t = w.get(e),
        n = a.get(e);
      return t && n ? We(t, n) : "off";
    };
  useLayoutEffect(() => {
    let t = v.current;
    if (!t) return;
    let n = () => {
      let n = t.getBoundingClientRect(),
        r = n.width / t.offsetWidth || 1,
        i = t.querySelector(`[data-node="${L}"]`)?.getBoundingClientRect();
      if (!i) return;
      let a = [];
      if (e === "org") {
        let e = (e) => ({
            l: (e.left - n.left) / r,
            rt: (e.right - n.left) / r,
            t: (e.top - n.top) / r,
            cx: ((e.left + e.right) / 2 - n.left) / r,
          }),
          o = ((i.left + i.right) / 2 - n.left) / r,
          s = (i.bottom - n.top) / r,
          c = [...t.querySelectorAll("[data-node]")]
            .filter((e) => e.dataset.node !== L)
            .map((t) => ({
              id: t.dataset.node,
              ...e(t.getBoundingClientRect()),
            })),
          l = [...new Set(c.map((e) => Math.round(e.t)))].sort((e, t) => e - t),
          u = (e) => l.indexOf(Math.round(e.t)),
          d = l.map((e, t) =>
            t === 0 ? e - Math.min(18, (e - s) / 2) : e - 12,
          ),
          f = c.filter((e) => u(e) === 0).sort((e, t) => e.l - t.l),
          p = f.slice(1).map((e, t) => (f[t].rt + e.l) / 2),
          m = p.length
            ? p.reduce((e, t) => (Math.abs(t - o) < Math.abs(e - o) ? t : e))
            : (f[0]?.rt ?? o) + 6;
        for (let e of c) {
          let t = u(e),
            n =
              t === 0
                ? [
                    [o, s],
                    [o, d[0]],
                    [e.cx, d[0]],
                    [e.cx, e.t],
                  ]
                : [
                    [o, s],
                    [o, d[0]],
                    [m, d[0]],
                    [m, d[t]],
                    [e.cx, d[t]],
                    [e.cx, e.t],
                  ];
          a.push({
            id: `${L}>${e.id}`,
            to: e.id,
            d: roundedPath(n),
            dot: [o, s],
          });
        }
        ne((e) =>
          e.length === a.length && e.every((e, t) => e.d === a[t].d) ? e : a,
        );
        return;
      }
      (t.querySelectorAll("[data-node]").forEach((e) => {
        let t = e.dataset.node;
        if (t === L) return;
        let o = e.getBoundingClientRect();
        if (o.top >= i.bottom - 1) return;
        let s = o.left >= i.right - 1 ? 1 : -1,
          c = ((s > 0 ? i.right : i.left) - n.left) / r,
          l = ((i.top + i.bottom) / 2 - n.top) / r,
          u = ((s > 0 ? o.left : o.right) - n.left) / r,
          d = ((o.top + o.bottom) / 2 - n.top) / r,
          f = Math.abs(u - c) * 0.55;
        a.push({
          id: `${L}>${t}`,
          to: t,
          d: `M${c} ${l}C${c + s * f} ${l} ${u - s * f} ${d} ${u} ${d}`,
          dot: [c, l],
        });
      }),
        ne((e) =>
          e.length === a.length && e.every((e, t) => e.d === a[t].d) ? e : a,
        ));
    };
    n();
    let r = new ResizeObserver(n);
    return (
      r.observe(t),
      t.querySelectorAll("[data-node]").forEach((e) => r.observe(e)),
      () => r.disconnect()
    );
  }, [y.join(","), d, e]);
  let E = (t) => {
    if (i)
      return <MiniSkeleton seed={y.indexOf(t)} tile={e === "org"} key={t} />;
    if (t === R)
      return (
        <div
          className={
            e === "org"
              ? "ui-atc-mini ui-atc-mini--ghost ui-atc-mini--tile"
              : "ui-atc-mini ui-atc-mini--ghost"
          }
          data-node={R}
          role="listitem"
          tabIndex={m === R ? 0 : -1}
          aria-label="Connect a tool"
          onClick={() => h(R)}
          onKeyDown={(e) => _(e, R)}
          onFocus={() => ee(R)}
          key={t}
        >
          <span className="ui-atc-mark" aria-hidden="true">
            <Icon icon={Plug01Icon} size={14} />
          </span>
          <span className="ui-atc-mini__text">
            <b>Connect a tool</b>
            <small>Search, a database</small>
          </span>
        </div>
      );
    let n = w.get(t),
      r = a.get(t);
    if (!n || !r) return null;
    let o = We(n, r),
      s = Ue(n),
      c = [
        r.calls ? U(r.calls, "call") : "No calls",
        r.avg === undefined ? null : V(r.avg),
        s === "ask" ? "Ask first" : null,
      ]
        .filter(Boolean)
        .join(" · ");
    return (
      <div
        className={
          e === "org" ? "ui-atc-mini ui-atc-mini--tile" : "ui-atc-mini"
        }
        data-node={t}
        data-status={o}
        data-selected={p === t || undefined}
        data-faded={(!!C && !C.has(t)) || undefined}
        role="listitem"
        tabIndex={m === t ? 0 : -1}
        title={n.description}
        aria-label={`${n.name}, ${n.source}, ${TOOL_STATE[o]}, ${MODE_LABEL[s]}, ${U(r.calls, "call")}${r.avg === undefined ? "" : `, ${V(r.avg)} on average`}`}
        aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
        onClick={() => h(t)}
        onKeyDown={(e) => _(e, t)}
        onFocus={(e) => e.target === e.currentTarget && ee(t)}
        key={t}
      >
        <span className="ui-atc-mark" aria-hidden="true">
          <ToolLogo tool={n} size={14} />
        </span>
        <span className="ui-atc-mini__text">
          <b dir="auto">{n.name}</b>
          {e === "org" ? (
            <small className="ui-atc-mini__meta ui-atc-num">
              <span title={U(r.calls, "call")}>
                <Icon icon={ArrowDataTransferHorizontalIcon} size={12} />
                {r.calls ? U(r.calls, "call") : "No calls"}
              </span>
              {r.avg !== undefined && (
                <span title="Average time of a call">
                  <Icon icon={Clock01Icon} size={12} />
                  {V(r.avg)}
                </span>
              )}
              {s === "ask" && <span>Ask first</span>}
            </small>
          ) : (
            <small className="ui-atc-num">{c}</small>
          )}
        </span>
        {o !== "idle" && <StatusChip status={o} label={TOOL_STATE[o]} />}
      </div>
    );
  };
  return (
    <section className="ui-atc-compact" aria-label={`${t.name} and its tools`}>
      <div
        ref={v}
        className={
          e === "org" ? "ui-atc-compact__map ui-atc-org" : "ui-atc-compact__map"
        }
        role="list"
        aria-label="Agent and tools"
        data-loading={!!i || undefined}
      >
        <Links
          links={te}
          state={(e) => (i || e === R ? "off" : T(e))}
          kept={C}
          paused={u}
          part="lines"
          still={!!i}
        />
        {e === "sides" && (
          <div className="ui-atc-compact__col" data-side="left">
            {b.map(E)}
          </div>
        )}
        {e === "sides" ? (
          <>
            {i ? (
              <MiniSkeleton agent seed={0} />
            ) : (
              <div
                className="ui-atc-mini ui-atc-mini--agent"
                data-node={L}
                data-status={n}
                data-selected={f || undefined}
                role="listitem"
                tabIndex={m === L ? 0 : -1}
                aria-label={`${t.name}, agent, ${AGENT_STATE[n]}, ${U(y.filter((e) => e !== R).length, "tool")}, ${U(o.calls, "call")} ${s}`}
                aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
                onClick={() => h(L)}
                onKeyDown={(e) => _(e, L)}
                onFocus={(e) => e.target === e.currentTarget && ee(L)}
              >
                <span
                  className="ui-atc-mark ui-atc-mark--big"
                  aria-hidden="true"
                >
                  <AgentMark id={t.id} busy={n === "running"} />
                </span>
                <span className="ui-atc-mini__text">
                  <b dir="auto">{t.name}</b>
                  <small>
                    <span className="ui-atc-mini__model" aria-hidden="true">
                      <MakerLogo maker={t.maker} name={t.model} />
                    </span>
                    {t.model}
                  </small>
                </span>
                <StatusChip status={n} label={AGENT_STATE[n]} />
              </div>
            )}
            <div className="ui-atc-compact__col" data-side="right">
              {x.map(E)}
            </div>
          </>
        ) : (
          <>
            {i ? (
              <MiniSkeleton agent seed={0} />
            ) : (
              <div
                className="ui-atc-mini ui-atc-mini--agent"
                data-node={L}
                data-status={n}
                data-selected={f || undefined}
                role="listitem"
                tabIndex={m === L ? 0 : -1}
                aria-label={`${t.name}, agent, ${AGENT_STATE[n]}, ${U(y.filter((e) => e !== R).length, "tool")}, ${U(o.calls, "call")} ${s}`}
                aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
                onClick={() => h(L)}
                onKeyDown={(e) => _(e, L)}
                onFocus={(e) => e.target === e.currentTarget && ee(L)}
              >
                <span
                  className="ui-atc-mark ui-atc-mark--big"
                  aria-hidden="true"
                >
                  <AgentMark id={t.id} busy={n === "running"} />
                </span>
                <span className="ui-atc-mini__text">
                  <b dir="auto">{t.name}</b>
                  <small>
                    <span className="ui-atc-mini__model" aria-hidden="true">
                      <MakerLogo maker={t.maker} name={t.model} />
                    </span>
                    {t.model}
                  </small>
                </span>
                <StatusChip status={n} label={AGENT_STATE[n]} />
              </div>
            )}
            <div
              className="ui-atc-org__row"
              style={{
                "--n": y.length,
                "--cols": Math.max(1, Math.ceil(y.length / 2)),
              }}
            >
              {y.map(E)}
            </div>
          </>
        )}
        <Links
          links={te}
          state={(e) => (i || e === R ? "off" : T(e))}
          kept={C}
          paused={u}
          part="dots"
          still={!!i}
        />
      </div>
    </section>
  );
}
function MiniSkeleton({ seed: e, agent: t, tile: n }) {
  let r = e % 8;
  return (
    <div
      className={
        t
          ? "ui-atc-mini ui-atc-mini--agent"
          : n
            ? "ui-atc-mini ui-atc-mini--tile"
            : "ui-atc-mini"
      }
      data-node={t ? L : `@skel${e}`}
      data-skel=""
    >
      <Skeleton width={t ? 30 : 24} height={t ? 30 : 24} radius={7} />
      <span className="ui-atc-mini__text ui-atc-mini__skel">
        <Skeleton width={st[r]} height={9} />
        <Skeleton width={lt[r] + 20} height={7} />
      </span>
    </div>
  );
}
var st = [112, 88, 128, 96, 104, 80, 120, 92],
  ct = [176, 148, 192, 160, 132, 184, 156, 168],
  lt = [72, 56, 84, 64, 60, 76, 68, 52];
function CardSkeleton({ x: e, y: t, seed: n }) {
  let r = n % 8;
  return (
    <div
      className="ui-atc-card"
      data-skel=""
      style={{
        left: e,
        top: t,
      }}
    >
      <span className="ui-atc-card__role ui-atc-skel-role">
        <Skeleton
          width={lt[r]}
          height={20}
          radius="var(--aui-radius-sm, 5px)"
        />
      </span>
      <span className="ui-atc-card__head">
        <Skeleton width={24} height={24} radius={7} />
        <b className="ui-atc-skel-line">
          <Skeleton width={st[r]} height={10} />
        </b>
        <Skeleton width={58} height={20} radius="var(--aui-radius-sm, 5px)" />
      </span>
      <span className="ui-atc-card__task ui-atc-skel-line">
        <Skeleton width={ct[r]} height={8} />
      </span>
      <span className="ui-atc-card__well">
        <Skeleton width={36} height={8} />
        <span className="ui-atc-card__model ui-atc-skel-line">
          <Skeleton width={[64, 80, 72][r % 3]} height={8} />
        </span>
        <Skeleton width={[60, 44, 52][r % 3]} height={8} />
      </span>
    </div>
  );
}
function Links({ links: e, state: t, kept: n, paused: r, part: i, still: a }) {
  let o = (e) => a || t(e) === "off";
  if (i === "dots") {
    let t = new Map();
    for (let n of e) {
      let e = n.dot.join(","),
        r = t.get(e);
      t.set(e, {
        at: n.dot,
        muted: r ? r.muted && o(n.to) : o(n.to),
      });
    }
    return (
      <svg className="ui-atc-links ui-atc-links--dots" aria-hidden="true">
        {[...t.values()].map((e) => (
          <circle
            className="ui-atc-dot"
            cx={e.at[0]}
            cy={e.at[1]}
            r={3.5}
            data-muted={e.muted || undefined}
            key={e.at.join(",")}
          />
        ))}
      </svg>
    );
  }
  let s = [...e].sort((e, t) => Number(o(t.to)) - Number(o(e.to)));
  return (
    <svg className="ui-atc-links" aria-hidden="true">
      {s.map((e) => {
        let i = a ? "off" : t(e.to);
        return (
          <g
            data-muted={o(e.to) || undefined}
            data-dashed={e.to === R || undefined}
            data-faded={(!!n && !n.has(e.to)) || undefined}
            key={e.id}
          >
            <path className="ui-atc-link" d={e.d} />
            {i === "running" && !r && <FlowLine d={e.d} seed={e.id.length} />}
          </g>
        );
      })}
    </svg>
  );
}
var ft = 1500;
function FlowLine({ d: e, seed: t }) {
  let n = useRef(null),
    r = useRef(null),
    i = "ui-atc-flow" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    useEffect(() => {
      let e = n.current,
        i = r.current;
      if (!e || !i || Le()) return;
      let a = e.getTotalLength();
      if (!a) return;
      let o = Math.min(160, a * 0.55),
        s = (e) => (e < 0.5 ? 2 * e * e : 1 - (-2 * e + 2) ** 2 / 2),
        c = performance.now() - ((t * 137) % 2150),
        l = 0,
        u = (t) => {
          let n = (t - c) % 2150,
            r = Math.min(n / ft, 1),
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
      <g className="ui-atc-flow">
        <defs>
          <linearGradient ref={r} id={i} gradientUnits="userSpaceOnUse">
            <stop offset="0%" className="ui-atc-flow__stop" stopOpacity={0} />
            <stop offset="100%" className="ui-atc-flow__stop" stopOpacity={1} />
          </linearGradient>
        </defs>
        <path
          ref={n}
          className="ui-atc-flow__line"
          d={e}
          stroke={`url(#${i})`}
        />
      </g>
    )
  );
}
function ZoomToolbar({
  zoom: e,
  onLocate: t,
  onFit: n,
  onZoom: r,
  onZoomReset: i,
}) {
  let a = (e, t, n, r) => (
    <button
      type="button"
      className="ui-atc-tb__btn"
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
      className="ui-atc-tb"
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
      {a("Go to the tool being called", Location01Icon, t)}
      <span className="ui-atc-tb__sep" aria-hidden="true" />
      {a("Fit to view", FitToScreenIcon, n, "⇧1")}
      {a("Zoom out", MinusSignIcon, () => r(1 / 1.2), "-")}
      <button
        type="button"
        className="ui-atc-tb__zoom"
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
var Z = ["Tool calls", "Failed"],
  ht = {
    "Tool calls": ToolsIcon,
    Failed: Alert02Icon,
  },
  gt = {
    "Tool calls": "calls",
    Failed: "failed",
  };
function CallsDrawer({
  height: e,
  folded: t,
  maxHeight: n,
  tab: r,
  narrow: i,
  rows: a,
  stats: o,
  failed: s,
  tools: c,
  now: u,
  rangeText: d,
  filter: m,
  openId: h,
  loading: _,
  empty: ne,
  onTab: y,
  onClearFilter: C,
  onFold: w,
  onResize: T,
  onResizing: E,
  onPick: re,
  onAddTool: ie,
}) {
  let ae = useRef(null),
    D = Math.max(160, n),
    se =
      o.calls -
      o.failed -
      a.filter((e) => e.status === "running" || e.status === "waiting").length,
    ce = o.calls
      ? Math.round((Math.max(0, o.calls - o.failed) / o.calls) * 100)
      : 0;
  return (
    <section
      className="ui-atc-run"
      data-folded={t || undefined}
      aria-label="Tool calls"
    >
      {!t && (
        <div
          className="ui-atc-run__grip"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize tool calls"
          aria-valuenow={Math.round(e)}
          aria-valuemin={160}
          aria-valuemax={Math.round(D)}
          tabIndex={0}
          onPointerDown={(t) => {
            let n = t.currentTarget;
            (n.setPointerCapture(t.pointerId),
              (ae.current = {
                y: t.clientY,
                h: e,
                s: n.getBoundingClientRect().width / n.offsetWidth || 1,
              }),
              E(true));
          }}
          onPointerMove={(e) => {
            let t = ae.current;
            t && T(Oe(t.h - (e.clientY - t.y) / t.s, 160, D));
          }}
          onPointerUp={() => {
            ((ae.current = null), E(false));
          }}
          onPointerCancel={() => {
            ((ae.current = null), E(false));
          }}
          onDoubleClick={() => T(280)}
          onKeyDown={(t) => {
            let n = t.shiftKey ? 64 : 16;
            if (t.key === "ArrowUp") T(Oe(e + n, 160, D));
            else if (t.key === "ArrowDown") T(Oe(e - n, 160, D));
            else if (t.key === "Home") T(160);
            else if (t.key === "End") T(D);
            else return;
            t.preventDefault();
          }}
        />
      )}
      <header className="ui-atc-run__head">
        <div
          className="ui-atc-tabs"
          role="tablist"
          aria-label="Tool calls"
          onKeyDown={(e) => rovingKey(e, Z, r, y)}
        >
          {Z.map((e) => (
            <button
              type="button"
              role="tab"
              id={`ui-atc-tab-${gt[e]}`}
              aria-selected={!t && r === e}
              aria-controls={t ? undefined : "ui-atc-run-body"}
              aria-label={
                e === "Failed" && s > 0 ? `Failed, ${s}` : i ? e : undefined
              }
              tabIndex={r === e ? 0 : -1}
              onClick={() => y(e)}
              key={e}
            >
              <Icon icon={ht[e]} size={14} />
              <span>{e}</span>
              {e === "Failed" && s > 0 && !_ && (
                <span className="ui-atc-tabs__count">{z.format(s)}</span>
              )}
            </button>
          ))}
        </div>
        {m && (
          <button
            type="button"
            className="ui-atc-filter"
            aria-label={`Showing ${m.name} only – show all tools`}
            title="Show all tools"
            onClick={C}
          >
            <ToolLogo tool={m} size={12} />
            <span>{m.name}</span>
            <Icon icon={Cancel01Icon} size={11} />
          </button>
        )}
        {ne ? (
          <span className="ui-atc-sum" />
        ) : _ ? (
          <Loading label="Loading the summary" className="ui-atc-sum">
            {[28, 30, 36, 40].map((e, t) => (
              <div
                data-skel=""
                className={t === 3 ? "ui-atc-sum__tokens" : undefined}
                key={t}
              >
                <span className="ui-atc-skel-dd">
                  <Skeleton width={e} height={8} />
                </span>
              </div>
            ))}
          </Loading>
        ) : (
          <dl className="ui-atc-sum" aria-label={`Tool calls ${d}`}>
            <div title={`${U(o.calls, "call")} ${d}`}>
              <dt className="ui-atc-sr">Calls</dt>
              <dd>
                <Icon icon={ToolsIcon} size={13} />
                <span className="ui-atc-num">{z.format(o.calls)}</span>
              </dd>
            </div>
            <div
              title={`${z.format(Math.max(0, se))} done, ${z.format(o.failed)} failed`}
            >
              <dt className="ui-atc-sr">Succeeded</dt>
              <dd>
                <Icon icon={CheckmarkCircle02Icon} size={13} />
                <span className="ui-atc-num">{o.calls ? `${ce}%` : "–"}</span>
              </dd>
            </div>
            <div className="ui-atc-sum__time" title="Average time of a call">
              <dt className="ui-atc-sr">Average time</dt>
              <dd>
                <Icon icon={Clock01Icon} size={13} />
                <span className="ui-atc-num">
                  {o.avg === undefined ? "–" : V(o.avg)}
                </span>
              </dd>
            </div>
            <div
              className="ui-atc-sum__tokens"
              title="Tokens the results added to the agent's context"
            >
              <dt className="ui-atc-sr">Tokens</dt>
              <dd>
                <span className="ui-atc-num ui-atc-sum__strong">
                  {B(o.tokens)}
                </span>
                <span>tokens</span>
              </dd>
            </div>
          </dl>
        )}
        <button
          type="button"
          className="ui-as-icon-btn ui-atc-run__fold"
          aria-label={t ? "Show tool calls" : "Fold tool calls"}
          aria-expanded={!t}
          onClick={w}
        >
          <Icon icon={ArrowDown01Icon} size={15} />
        </button>
      </header>
      {!t && (
        <div
          className="ui-atc-run__body"
          id="ui-atc-run-body"
          role="tabpanel"
          aria-labelledby={`ui-atc-tab-${gt[r]}`}
        >
          {_ ? (
            <TableSkeleton />
          ) : a.length ? (
            <CallsTable rows={a} tools={c} now={u} openId={h} onPick={re} />
          ) : ne ? (
            <EmptyState
              bare
              icon={Plug01Icon}
              title="No tool calls yet"
              text="Connect a tool – every call the agent makes shows up here with what went in and what came back."
              action={
                <button type="button" className="ui-atc-btn" onClick={ie}>
                  <Icon icon={PlusSignIcon} size={14} />
                  Connect tool
                </button>
              }
            />
          ) : (
            <EmptyState
              bare
              icon={r === "Failed" ? CheckmarkCircle02Icon : ToolsIcon}
              title={r === "Failed" ? "Nothing failed" : "No calls"}
              text={`${r === "Failed" ? "No call" : "The agent made no call"}${m ? ` to ${m.name}` : ""} ${d}${r === "Failed" ? " went wrong" : ""}.`}
            />
          )}
        </div>
      )}
    </section>
  );
}
function CallsTable({ rows: e, tools: t, now: n, openId: r, onPick: i }) {
  let [a, o] = useState(null),
    s = a && e.some((e) => e.id === a) ? a : e[0]?.id,
    c = useRef(null);
  return (
    (c.current ||= new Set(e.map((e) => e.id))),
    (
      <table className="ui-atc-table" aria-label="Tool calls, newest first">
        <thead>
          <tr>
            <th scope="col" className="ui-atc-table__time">
              Time
            </th>
            <th scope="col" className="ui-atc-table__tool">
              Tool
            </th>
            <th scope="col" className="ui-atc-table__input">
              Input
            </th>
            <th scope="col" className="ui-atc-table__status">
              Status
            </th>
            <th scope="col" data-num className="ui-atc-table__len">
              Duration
            </th>
            <th scope="col" data-num className="ui-atc-table__tokens">
              Tokens
            </th>
            <th scope="col" className="ui-atc-table__run">
              Run
            </th>
          </tr>
        </thead>
        <tbody
          onKeyDown={(e) =>
            e.key === "Enter" || e.key === " "
              ? undefined
              : Qe(e, "tr[tabindex]")
          }
        >
          {e.map((e) => {
            let a = t.get(e.tool),
              l = Re(e, n),
              u = !c.current.has(e.id);
            return (
              <tr
                data-open={r === e.id || undefined}
                data-fresh={u || undefined}
                data-status={e.status}
                tabIndex={s === e.id ? 0 : -1}
                aria-label={`${Ne(e.at, n)}, ${a?.name ?? e.tool}, ${CALL_STATUS[e.status]}${l === undefined ? "" : `, ${ze(e, n)}`}, ${Fe(e.input)}`}
                onFocus={() => o(e.id)}
                onClick={() => i(e.id)}
                onKeyDown={(t) => {
                  (t.key === "Enter" || t.key === " ") &&
                    (t.preventDefault(), i(e.id));
                }}
                key={e.id}
              >
                <td
                  className="ui-atc-table__time ui-atc-num"
                  title={new Date(e.at).toLocaleString()}
                >
                  {Ne(e.at, n)}
                </td>
                <th scope="row" className="ui-atc-table__tool">
                  <span className="ui-atc-table__name">
                    <span className="ui-atc-tool" aria-hidden="true">
                      {a ? <ToolLogo tool={a} size={12} /> : null}
                    </span>
                    <span
                      className="ui-atc-table__label"
                      dir="auto"
                      title={a?.name ?? e.tool}
                    >
                      {a?.name ?? e.tool}
                    </span>
                  </span>
                </th>
                <td className="ui-atc-table__input" title={Fe(e.input)}>
                  {Fe(e.input) || "–"}
                </td>
                <td className="ui-atc-table__status">
                  <StatusChip status={e.status} label={CALL_STATUS[e.status]} />
                </td>
                <td data-num className="ui-atc-table__len">
                  {ze(e, n)}
                </td>
                <td data-num className="ui-atc-table__tokens">
                  {e.tokens === undefined ? "–" : B(e.tokens)}
                </td>
                <td className="ui-atc-table__run" title={e.run}>
                  {e.run ?? "–"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    )
  );
}
var yt = [76, 92, 64, 84, 72, 88, 68, 80],
  Q = [260, 200, 236, 180, 248, 212, 192, 224];
function TableSkeleton() {
  return (
    <Loading label="Loading the tool calls">
      <table className="ui-atc-table" aria-hidden="true">
        <thead>
          <tr>
            <th className="ui-atc-table__time">Time</th>
            <th className="ui-atc-table__tool">Tool</th>
            <th className="ui-atc-table__input">Input</th>
            <th className="ui-atc-table__status">Status</th>
            <th data-num className="ui-atc-table__len">
              Duration
            </th>
            <th data-num className="ui-atc-table__tokens">
              Tokens
            </th>
            <th className="ui-atc-table__run">Run</th>
          </tr>
        </thead>
        <tbody>
          {yt.map((e, t) => (
            <tr data-skel="" key={t}>
              <td className="ui-atc-table__time">
                <span className="ui-atc-skel-cell">
                  <Skeleton width={52} height={8} />
                </span>
              </td>
              <td className="ui-atc-table__tool">
                <span className="ui-atc-table__name">
                  <Skeleton width={20} height={20} radius={5} />
                  <Skeleton width={e} height={8} />
                </span>
              </td>
              <td className="ui-atc-table__input">
                <span className="ui-atc-skel-cell">
                  <Skeleton width={Q[t]} height={8} />
                </span>
              </td>
              <td className="ui-atc-table__status">
                <span className="ui-atc-skel-cell">
                  <Skeleton
                    width={54}
                    height={20}
                    radius="var(--aui-radius-sm, 5px)"
                  />
                </span>
              </td>
              <td data-num className="ui-atc-table__len">
                <span className="ui-atc-skel-cell" data-num>
                  <Skeleton width={34} height={8} />
                </span>
              </td>
              <td data-num className="ui-atc-table__tokens">
                <span className="ui-atc-skel-cell" data-num>
                  <Skeleton width={30} height={8} />
                </span>
              </td>
              <td className="ui-atc-table__run">
                <span className="ui-atc-skel-cell">
                  <Skeleton width={68} height={8} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Loading>
  );
}
function Panel({
  panelRef: e,
  sheet: t,
  mark: n,
  title: r,
  sub: i,
  chip: a,
  label: o,
  onClose: s,
  children: c,
}) {
  let l = "ui-atc-panel-title" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <aside
      ref={e}
      className="ui-atc-panel"
      data-sheet={t || undefined}
      tabIndex={-1}
      aria-labelledby={l}
      role={t ? "dialog" : "region"}
      aria-modal={t || undefined}
      onKeyDown={t ? Xe : undefined}
    >
      <header className="ui-atc-panel__head">
        <span className="ui-atc-mark ui-atc-mark--big" aria-hidden="true">
          {n}
        </span>
        <span className="ui-atc-panel__title">
          <b id={l} title={r} dir="auto">
            {r}
          </b>
          <small title={i}>{i}</small>
        </span>
        {a}
        <button
          type="button"
          className="ui-as-icon-btn"
          aria-label={o}
          aria-keyshortcuts="Escape"
          onClick={s}
        >
          <Icon icon={Cancel01Icon} size={15} />
        </button>
      </header>
      {c}
    </aside>
  );
}
function ApprovalNote({ call: e, tool: t, onResolve: n }) {
  return (
    <div
      className="ui-atc-note"
      role="group"
      aria-label="Waiting for your answer"
    >
      <span className="ui-atc-note__text">
        <Icon icon={Clock01Icon} size={14} />
        <span dir="auto">
          {"Wants to call "}
          {t?.name ?? e.tool}
          {typeof e.input.channel == "string" ? ` in ${e.input.channel}` : ""}
          {": "}
          <q>{String(e.input.text ?? e.input.subject ?? Fe(e.input))}</q>
        </span>
      </span>
      <span className="ui-atc-note__actions">
        <button
          type="button"
          className="ui-atc-btn"
          onClick={() => n(e, "reject")}
        >
          Reject
        </button>
        <button
          type="button"
          className="ui-atc-btn ui-atc-btn--primary"
          onClick={() => n(e, "approve")}
        >
          <Icon icon={Tick02Icon} size={14} />
          Approve
        </button>
      </span>
    </div>
  );
}
function AgentPanel({
  panelRef: e,
  agent: t,
  state: n,
  stats: r,
  tools: i,
  statsBy: a,
  rangeText: o,
  sheet: s,
  onPick: c,
  onAddTool: l,
  onClose: u,
}) {
  return (
    <Panel
      panelRef={e}
      onClose={u}
      sheet={s}
      mark={<AgentMark id={t.id} busy={n === "running"} />}
      title={t.name}
      sub={`${t.model} · Agent`}
      chip={<StatusChip status={n} label={AGENT_STATE[n]} />}
      label="Close agent panel"
    >
      <div
        className="ui-atc-panel__body"
        tabIndex={0}
        aria-label={`${t.name} details`}
      >
        <p className="ui-atc-panel__text" dir="auto">
          {t.task}
        </p>
        <Stats stats={r} rangeText={o} />
        <section className="ui-atc-section">
          <h3 className="ui-atc-label">
            {"Tools "}
            <span className="ui-atc-num">{i.length}</span>
          </h3>
          {i.length > 0 && (
            <ul className="ui-atc-list">
              {i.map((e) => {
                let t = a.get(e.id),
                  n = t ? We(e, t) : "idle";
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      className="ui-atc-row"
                      aria-label={`${e.name}, ${TOOL_STATE[n]}, ${U(t?.calls ?? 0, "call")}`}
                      onClick={() => c(e.id)}
                    >
                      <span
                        className="ui-atc-tool ui-atc-tool--row"
                        aria-hidden="true"
                      >
                        <ToolLogo tool={e} size={12} />
                      </span>
                      <span
                        className="ui-atc-row__name"
                        dir="auto"
                        title={e.name}
                      >
                        {e.name}
                      </span>
                      <span className="ui-atc-row__meta ui-atc-num">
                        {t?.calls
                          ? U(t.calls, "call")
                          : Ue(e) === "off"
                            ? "Off"
                            : "No calls"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <button type="button" className="ui-atc-link-btn" onClick={l}>
            <Icon icon={PlusSignIcon} size={13} />
            Connect a tool
          </button>
        </section>
      </div>
    </Panel>
  );
}
function Stats({ stats: e, rangeText: t }) {
  return (
    <dl className="ui-atc-stats" aria-label={`Numbers ${t}`}>
      <div>
        <dt>Calls</dt>
        <dd className="ui-atc-num">{z.format(e.calls)}</dd>
      </div>
      <div>
        <dt>Failed</dt>
        <dd className="ui-atc-num">
          {e.calls
            ? e.failed
              ? `${z.format(e.failed)} · ${Math.round((e.failed / e.calls) * 100)}%`
              : "0"
            : "–"}
        </dd>
      </div>
      <div>
        <dt>Avg. time</dt>
        <dd className="ui-atc-num">{e.avg === undefined ? "–" : V(e.avg)}</dd>
      </div>
      <div title="Tokens the results added to the agent's context">
        <dt>Tokens</dt>
        <dd className="ui-atc-num">{B(e.tokens)}</dd>
      </div>
    </dl>
  );
}
var Tt = ["auto", "ask", "off"],
  Et = {
    auto: {
      label: "Allowed",
      text: (e, t) => `${e} calls ${t} on its own whenever it needs to.`,
    },
    ask: {
      label: "Ask first",
      text: (e, t) => `${e} waits for someone to approve each call to ${t}.`,
    },
    off: {
      label: "Paused",
      text: (e, t) =>
        `${e} can't call ${t} until you allow it again. It stays connected.`,
    },
  };
function ToolPanel({
  panelRef: e,
  tool: t,
  agentName: n,
  stats: r,
  state: i,
  calls: o,
  waiting: s,
  now: c,
  rangeText: u,
  sheet: d,
  onMode: f,
  onPick: p,
  onResolve: m,
  onRetry: h,
  onShowAll: _,
  onDisconnect: ee,
  onClose: y,
}) {
  let [b, x] = useState(false),
    S = Ue(t),
    C = (e) => e !== S && f(e),
    w = r.last?.status === "failed" ? r.last : undefined,
    T = s.length + +!!w,
    E = [
      U(r.calls, "call"),
      r.failed ? `${z.format(r.failed)} failed` : null,
      r.avg === undefined ? null : `${V(r.avg)} on average`,
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <Panel
      panelRef={e}
      onClose={y}
      sheet={d}
      mark={<ToolLogo tool={t} size={16} />}
      title={t.name}
      sub={t.source}
      chip={<StatusChip status={i} label={TOOL_STATE[i]} />}
      label="Close tool panel"
    >
      <div
        className="ui-atc-panel__body"
        tabIndex={0}
        aria-label={`${t.name} details`}
      >
        <p className="ui-atc-panel__text" dir="auto">
          {t.description}
        </p>
        {T > 0 && (
          <section className="ui-atc-section" aria-label="Needs your attention">
            <h3 className="ui-atc-label">
              {"Needs you "}
              <span className="ui-atc-num">{T}</span>
            </h3>
            {s.map((e) => (
              <ApprovalNote call={e} tool={t} onResolve={m} key={e.id} />
            ))}
            {w && (
              <div
                className="ui-atc-note"
                data-tone="error"
                role="group"
                aria-label="Last call failed"
              >
                <span className="ui-atc-note__text">
                  <Icon icon={Alert02Icon} size={14} />
                  <span>
                    <span className="ui-atc-note__title">
                      {"The last call failed "}
                      {Pe(w.at, c)}
                    </span>
                    <span
                      className="ui-atc-note__detail"
                      dir="auto"
                      title={w.error}
                    >
                      {w.error ?? "Nothing came back."}
                    </span>
                  </span>
                </span>
                <span className="ui-atc-note__actions">
                  <button
                    type="button"
                    className="ui-atc-btn"
                    onClick={() => p(w.id)}
                  >
                    View call
                  </button>
                  <button
                    type="button"
                    className="ui-atc-btn ui-atc-btn--primary"
                    disabled={S === "off"}
                    title={S === "off" ? "Allow access to retry" : undefined}
                    onClick={() => h(w)}
                  >
                    <Icon icon={RepeatIcon} size={14} />
                    Retry
                  </button>
                </span>
              </div>
            )}
          </section>
        )}
        <section className="ui-atc-section">
          <h3 className="ui-atc-label" id={`ui-atc-mode-${t.id}`}>
            Agent access
          </h3>
          <div
            className="ui-atc-modes"
            role="radiogroup"
            aria-labelledby={`ui-atc-mode-${t.id}`}
            onKeyDown={(e) =>
              rovingKey(
                e,
                Tt,
                S,
                (t) => (
                  C(t),
                  requestAnimationFrame(() =>
                    e.currentTarget
                      .querySelector('[aria-checked="true"]')
                      ?.focus(),
                  )
                ),
              )
            }
          >
            {Tt.map((e) => (
              <button
                type="button"
                role="radio"
                aria-checked={S === e}
                tabIndex={S === e ? 0 : -1}
                onClick={() => C(e)}
                key={e}
              >
                {Et[e].label}
              </button>
            ))}
          </div>
          <p className="ui-atc-hint">{Et[S].text(n, t.name)}</p>
        </section>
        <section className="ui-atc-section">
          <h3 className="ui-atc-label">History</h3>
          <p className="ui-atc-facts">
            {r.calls ? (
              <>
                <span className="ui-atc-num">{E}</span> {u}
              </>
            ) : (
              `No calls ${u}.`
            )}
          </p>
          {o.length > 0 && (
            <ul className="ui-atc-list">
              {o.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    className="ui-atc-row"
                    aria-label={`${Ne(e.at, c)}, ${CALL_STATUS[e.status]}, ${Fe(e.input)}`}
                    onClick={() => p(e.id)}
                  >
                    <span
                      className="ui-atc-row__glyph"
                      data-status={e.status}
                      aria-hidden="true"
                    >
                      <StatusGlyph status={e.status} />
                    </span>
                    <span
                      className="ui-atc-row__name"
                      title={Fe(e.input)}
                      dir="auto"
                    >
                      {Ot(e)}
                    </span>
                    <span className="ui-atc-row__meta ui-atc-num">
                      {Pe(e.at, c)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {r.calls > o.length && (
            <button type="button" className="ui-atc-link-btn" onClick={_}>
              {"All "}
              {z.format(r.calls)}
              {" calls in the table"}
              <Icon icon={ArrowDown01Icon} size={12} />
            </button>
          )}
        </section>
        <details className="ui-atc-details">
          <summary>
            <Icon icon={ArrowRight01Icon} size={12} />
            Technical details
          </summary>
          <dl className="ui-atc-kv">
            <div>
              <dt>Function</dt>
              <dd>
                <code>{t.fn}</code>
              </dd>
            </div>
            <div>
              <dt>Source</dt>
              <dd>{t.source}</dd>
            </div>
          </dl>
          {!!t.params?.length && (
            <ul className="ui-atc-params" aria-label="Parameters">
              {t.params.map((e) => (
                <li key={e.name}>
                  <code>{e.name}</code>
                  <span>{e.type}</span>
                  {e.required && (
                    <span className="ui-atc-params__req">required</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </details>
      </div>
      <footer className="ui-atc-panel__foot">
        {b ? (
          <div
            className="ui-atc-confirm"
            role="group"
            aria-label={`Disconnect ${t.name}?`}
          >
            <span>
              {"Disconnect "}
              {t.name}
              {"? "}
              {n}
              {" loses access; past calls stay."}
            </span>
            <span className="ui-atc-note__actions">
              <button
                type="button"
                className="ui-atc-btn"
                onClick={() => x(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ui-atc-btn ui-atc-btn--danger"
                onClick={ee}
                autoFocus
              >
                Disconnect
              </button>
            </span>
          </div>
        ) : (
          <button
            type="button"
            className="ui-atc-link-btn ui-atc-link-btn--danger"
            title={`Disconnect ${t.name}`}
            onClick={() => x(true)}
          >
            <Icon icon={Plug01Icon} size={13} />
            <span>
              {"Disconnect "}
              {t.name}
            </span>
          </button>
        )}
      </footer>
    </Panel>
  );
}
var Ot = (e) => {
  let t = e.input ?? {},
    n =
      t.text ??
      t.query ??
      t.url ??
      t.path ??
      t.title ??
      t.payment_id ??
      t.subject ??
      Object.values(t)[0];
  return n === undefined ? "–" : String(n);
};
function ToolPicker({
  agent: e,
  tools: t,
  catalog: n,
  onConnect: r,
  onDisconnect: i,
  onClose: a,
}) {
  let o = useRef(null),
    s = new Set(t.map((e) => e.id)),
    [c] = useState(() =>
      n.map((e) => ({
        id: e.id,
        name: e.name,
        domain: e.source,
        category: e.source.split(" · ")[0],
        description: e.description,
        features: e.features ?? [e.description],
        icon: <ToolLogo tool={e} size={20} />,
        tile: "#ffffff",
        connected: s.has(e.id),
      })),
    );
  return (
    useEffect(() => {
      requestAnimationFrame(() => o.current?.querySelector("input")?.focus());
    }, []),
    (
      <div
        className="ui-atc-overlay"
        onPointerDown={(e) => e.target === e.currentTarget && a()}
      >
        <div
          ref={o}
          className="ui-atc-picker"
          role="dialog"
          aria-modal="true"
          aria-label={`Connect a tool to ${e.name}`}
          onKeyDown={Xe}
        >
          <IntegrationPicker
            integrations={c}
            appName={e.name}
            appIcon={<AgentMark id={e.id} />}
            defaultSelected={c.find((e) => !e.connected)?.id}
            labels={{
              title: "Tools",
              search: "Search tools",
            }}
            action="connect"
            onToggle={(e, t) => {
              let a = n.find((t) => t.id === e);
              a && (t ? r : i)(a);
            }}
            onBack={a}
            onClose={a}
          />
        </div>
      </div>
    )
  );
}
function CallPanel({
  panelRef: e,
  call: t,
  tool: n,
  now: r,
  sheet: i,
  onTool: o,
  onResolve: s,
  onCopy: c,
  onClose: l,
}) {
  let u = JSON.stringify(t.input ?? {}, null, 2);
  return (
    <Panel
      panelRef={e}
      onClose={l}
      sheet={i}
      mark={n ? <ToolLogo tool={n} size={16} /> : null}
      title={n?.name ?? t.tool}
      sub={`${n?.fn ?? t.tool} · ${Ne(t.at, r)}`}
      chip={<StatusChip status={t.status} label={CALL_STATUS[t.status]} />}
      label="Close call panel"
    >
      <div
        className="ui-atc-panel__body"
        tabIndex={0}
        aria-label="Call details"
      >
        {t.status === "waiting" && (
          <ApprovalNote call={t} tool={n} onResolve={s} />
        )}
        {t.error && (
          <div className="ui-atc-note" data-tone="error">
            <span className="ui-atc-note__text">
              <Icon icon={Alert02Icon} size={14} />
              <span dir="auto">{t.error}</span>
            </span>
          </div>
        )}
        <dl className="ui-atc-stats">
          <div>
            <dt>Duration</dt>
            <dd className="ui-atc-num">{ze(t, r)}</dd>
          </div>
          <div title="Tokens the result added to the agent's context">
            <dt>Tokens</dt>
            <dd className="ui-atc-num">
              {t.tokens === undefined ? "–" : B(t.tokens)}
            </dd>
          </div>
          <div>
            <dt>Started</dt>
            <dd className="ui-atc-num" title={new Date(t.at).toLocaleString()}>
              {Pe(t.at, r)}
            </dd>
          </div>
          <div>
            <dt>Run</dt>
            <dd className="ui-atc-mono" title={t.run}>
              {t.run ?? "–"}
            </dd>
          </div>
        </dl>
        <section className="ui-atc-section">
          <h3 className="ui-atc-label ui-atc-label--bar">
            Input
            <button
              type="button"
              className="ui-atc-copy"
              aria-label="Copy the input"
              title="Copy"
              onClick={() => c(u)}
            >
              <Icon icon={Copy01Icon} size={13} />
            </button>
          </h3>
          <pre className="ui-atc-code" dir="ltr">
            {u}
          </pre>
        </section>
        <section className="ui-atc-section">
          <h3 className="ui-atc-label ui-atc-label--bar">
            Output
            {t.output && (
              <button
                type="button"
                className="ui-atc-copy"
                aria-label="Copy the output"
                title="Copy"
                onClick={() => c(t.output)}
              >
                <Icon icon={Copy01Icon} size={13} />
              </button>
            )}
          </h3>
          {t.output ? (
            <pre className="ui-atc-code ui-atc-code--out" dir="auto">
              {t.output}
            </pre>
          ) : (
            <p className="ui-atc-hint">
              {t.status === "running"
                ? "Waiting for the result…"
                : t.status === "waiting"
                  ? "Runs once someone approves it."
                  : t.status === "rejected"
                    ? "Rejected – it never ran."
                    : "Nothing came back."}
            </p>
          )}
        </section>
        {n && (
          <button
            type="button"
            className="ui-atc-link-btn"
            onClick={() => o(n.id)}
          >
            {"All calls to "}
            {n.name}
            <Icon icon={ArrowRight01Icon} size={12} />
          </button>
        )}
      </div>
    </Panel>
  );
}
function jt(e) {
  let t = 20 * e;
  for (; t < 16;) t *= 2;
  return t;
}
export {
  AgentToolCallsScreen,
  sampleAgent,
  sampleCalls,
  sampleTools,
  toolCatalog,
  SAMPLE_NOW,
};
