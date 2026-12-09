/* eslint-disable @typescript-eslint/ban-ts-comment, react-hooks/exhaustive-deps, react-hooks/set-state-in-effect, react-hooks/refs, prefer-const, @typescript-eslint/no-unused-expressions --
   kept exactly as upstream wrote it so the thread behaves the same; measured against the upstream site. */
// @ts-nocheck -- faithful conversion of upstream's minified agent-thread chunk (~65 KB of JS); the typed API is in ./index.tsx.
/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../components/button";
import { ChatComposer } from "../../components/chat-composer";
import {
  AppShell,
  ArrowLeft01Icon,
  ArtifactChips,
  CheckListIcon,
  EmptyState,
  Icon,
  Loading,
  SettingsIcon,
  Skeleton,
  Spinner,
  Wireframe,
  fileGlyph,
  useShellWorkArea,
  useWorkArea,
} from "../app-shell";
import {
  ArrowRight01Icon,
  Clock01Icon,
  File02Icon,
  PencilEdit02Icon,
  Search01Icon,
  SidebarLeftIcon_r as CancelIcon,
  Tick02Icon,
} from "../app-shell/icons";
import {
  Alert02Icon,
  ArrowDown02Icon,
  ArrowUp02Icon,
  Brain02Icon,
  BubbleChatAddIcon,
  InboxIcon,
  Message01Icon,
  Mic01Icon,
} from "./icons";

let ue = [
    [
      "path",
      {
        d: "M20.4879 15C19.2524 18.4956 15.9187 21 12 21C7.02943 21 3 16.9706 3 12C3 7.02943 7.02943 3 12 3C15.7292 3 18.9286 5.26806 20.2941 8.5",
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
        d: "M15 9H18C19.4142 9 20.1213 9 20.5607 8.56066C21 8.12132 21 7.41421 21 6V3",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.5",
        key: "1",
      },
    ],
  ],
  de = [
    [
      "path",
      {
        d: "M19 4H5C4.06812 4 3.60218 4 3.23463 4.15224C2.74458 4.35523 2.35523 4.74458 2.15224 5.23463C2 5.60218 2 6.06812 2 7C2 7.93188 2 8.39782 2.15224 8.76537C2.35523 9.25542 2.74458 9.64477 3.23463 9.84776C3.60218 10 4.06812 10 5 10H19C19.9319 10 20.3978 10 20.7654 9.84776C21.2554 9.64477 21.6448 9.25542 21.8478 8.76537C22 8.39782 22 7.93188 22 7C22 6.06812 22 5.60218 21.8478 5.23463C21.6448 4.74458 21.2554 4.35523 20.7654 4.15224C20.3978 4 19.9319 4 19 4Z",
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
        d: "M19 14H5C4.06812 14 3.60218 14 3.23463 14.1522C2.74458 14.3552 2.35523 14.7446 2.15224 15.2346C2 15.6022 2 16.0681 2 17C2 17.9319 2 18.3978 2.15224 18.7654C2.35523 19.2554 2.74458 19.6448 3.23463 19.8478C3.60218 20 4.06812 20 5 20H19C19.9319 20 20.3978 20 20.7654 19.8478C21.2554 19.6448 21.6448 19.2554 21.8478 18.7654C22 18.3978 22 17.9319 22 17C22 16.0681 22 15.6022 21.8478 15.2346C21.6448 14.7446 21.2554 14.3552 20.7654 14.1522C20.3978 14 19.9319 14 19 14Z",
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
        d: "M6.125 7H6M6.25 7C6.25 7.13807 6.13807 7.25 6 7.25C5.86193 7.25 5.75 7.13807 5.75 7C5.75 6.86193 5.86193 6.75 6 6.75C6.13807 6.75 6.25 6.86193 6.25 7Z",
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
        d: "M10.125 7H10M10.25 7C10.25 7.13807 10.1381 7.25 10 7.25C9.86193 7.25 9.75 7.13807 9.75 7C9.75 6.86193 9.86193 6.75 10 6.75C10.1381 6.75 10.25 6.86193 10.25 7Z",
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
        d: "M6.125 17H6M6.25 17C6.25 17.1381 6.13807 17.25 6 17.25C5.86193 17.25 5.75 17.1381 5.75 17C5.75 16.8619 5.86193 16.75 6 16.75C6.13807 16.75 6.25 16.8619 6.25 17Z",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.5",
        key: "4",
      },
    ],
    [
      "path",
      {
        d: "M10.125 17H10M10.25 17C10.25 17.1381 10.1381 17.25 10 17.25C9.86193 17.25 9.75 17.1381 9.75 17C9.75 16.8619 9.86193 16.75 10 16.75C10.1381 16.75 10.25 16.8619 10.25 17Z",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.5",
        key: "5",
      },
    ],
  ],
  fe = [
    [
      "path",
      {
        d: "M2 11C2 7.70017 2 6.05025 3.02513 5.02513C4.05025 4 5.70017 4 9 4H10C13.2998 4 14.9497 4 15.9749 5.02513C17 6.05025 17 7.70017 17 11V13C17 16.2998 17 17.9497 15.9749 18.9749C14.9497 20 13.2998 20 10 20H9C5.70017 20 4.05025 20 3.02513 18.9749C2 17.9497 2 16.2998 2 13V11Z",
        stroke: "currentColor",
        strokeWidth: "1.5",
        key: "0",
      },
    ],
    [
      "path",
      {
        d: "M17 8.90585L17.1259 8.80196C19.2417 7.05623 20.2996 6.18336 21.1498 6.60482C22 7.02628 22 8.42355 22 11.2181V12.7819C22 15.5765 22 16.9737 21.1498 17.3952C20.2996 17.8166 19.2417 16.9438 17.1259 15.198L17 15.0941",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeWidth: "1.5",
        key: "1",
      },
    ],
    [
      "circle",
      {
        cx: "11.5",
        cy: "9.5",
        r: "1.5",
        stroke: "currentColor",
        strokeWidth: "1.5",
        key: "2",
      },
    ],
  ],
  T = (e) => Date.now() - e * 6e4,
  pe = (e) => [
    {
      label: "Thread",
      icon: Message01Icon,
    },
    {
      label: "Inbox",
      icon: InboxIcon,
      count: e || undefined,
    },
    {
      label: "Tasks",
      icon: CheckListIcon,
    },
    {
      label: "Memory",
      icon: Brain02Icon,
    },
  ],
  me = [
    {
      label: "Workspace",
      items: [
        {
          label: "Settings",
          icon: SettingsIcon,
        },
      ],
    },
  ],
  E = {
    ingest: {
      id: "ingest",
      title: "Ingest pipeline",
      status: "Picking a queue",
      steps: {
        done: 2,
        total: 4,
      },
    },
    dashboard: {
      id: "dashboard",
      title: "Client dashboard",
      status: "Drawing the empty states",
      steps: {
        done: 1,
        total: 3,
      },
    },
    weekly: {
      id: "weekly",
      title: "Weekly update",
      status: "Ready to send",
      steps: {
        done: 2,
        total: 3,
      },
    },
    api: {
      id: "api",
      title: "API migration",
      status: "Moving our own apps",
      steps: {
        done: 1,
        total: 4,
      },
    },
    auth: {
      id: "auth",
      title: "Auth refactor",
      status: "Merged and on staging",
      done: true,
      steps: {
        done: 2,
        total: 2,
      },
    },
    usage: {
      id: "usage",
      title: "Usage page",
      status: "Shipped to Northwind",
      done: true,
      steps: {
        done: 3,
        total: 3,
      },
    },
    docs: {
      id: "docs",
      title: "Docs site",
      status: "Published with four guides",
      done: true,
      steps: {
        done: 3,
        total: 3,
      },
    },
  },
  D = {
    queue: {
      id: "queue",
      kind: "decision",
      question: "Which queue should the ingest service use?",
      task: "Ingest pipeline",
    },
    emptyState: {
      id: "empty-state",
      kind: "pick",
      question: "Which empty state for the dashboard?",
      task: "Client dashboard",
    },
    weekly: {
      id: "weekly",
      kind: "approval",
      question: "Send the weekly update to Northwind?",
      task: "Weekly update",
    },
  },
  O = {
    illustration: [
      {
        x: 48,
        y: 16,
        w: 24,
        h: 20,
        r: 5,
        tone: "mid",
      },
      {
        x: 34,
        y: 44,
        w: 52,
        h: 4,
        tone: "mid",
      },
      {
        x: 42,
        y: 52,
        w: 36,
        h: 3,
        tone: "soft",
      },
      {
        x: 50,
        y: 61,
        w: 20,
        h: 7,
        r: 3,
        tone: "ink",
      },
    ],
    checklist: [
      {
        x: 12,
        y: 12,
        w: 44,
        h: 5,
        tone: "mid",
      },
      {
        x: 12,
        y: 22,
        w: 96,
        h: 3,
        r: 1.5,
        tone: "soft",
      },
      {
        x: 12,
        y: 22,
        w: 32,
        h: 3,
        r: 1.5,
        tone: "ink",
      },
      {
        x: 12,
        y: 34,
        w: 8,
        h: 8,
        r: 4,
        tone: "ink",
      },
      {
        x: 26,
        y: 36,
        w: 54,
        h: 4,
        tone: "mid",
      },
      {
        x: 12,
        y: 48,
        w: 8,
        h: 8,
        r: 4,
        tone: "soft",
      },
      {
        x: 26,
        y: 50,
        w: 46,
        h: 4,
        tone: "soft",
      },
      {
        x: 12,
        y: 62,
        w: 8,
        h: 8,
        r: 4,
        tone: "soft",
      },
      {
        x: 26,
        y: 64,
        w: 38,
        h: 4,
        tone: "soft",
      },
    ],
    sample: [
      {
        x: 14,
        y: 46,
        w: 10,
        h: 22,
        tone: "soft",
      },
      {
        x: 30,
        y: 36,
        w: 10,
        h: 32,
        tone: "soft",
      },
      {
        x: 46,
        y: 50,
        w: 10,
        h: 18,
        tone: "soft",
      },
      {
        x: 62,
        y: 28,
        w: 10,
        h: 40,
        tone: "soft",
      },
      {
        x: 78,
        y: 40,
        w: 10,
        h: 28,
        tone: "soft",
      },
      {
        x: 94,
        y: 22,
        w: 10,
        h: 46,
        tone: "soft",
      },
      {
        x: 34,
        y: 12,
        w: 52,
        h: 12,
        r: 6,
        tone: "ink",
      },
    ],
  },
  k = {
    queue: {
      ...D.queue,
      taskId: "ingest",
      options: [
        {
          id: "kafka",
          title: "Kafka",
          summary: "A durable log – a day of events to replay after a bad deploy",
          recommended: true,
        },
        {
          id: "sqs",
          title: "SQS",
          summary: "Managed, nothing to run – but no replay",
        },
        {
          id: "pg",
          title: "Postgres queue",
          summary: "The database you already have – won't keep up with the bursts",
        },
        {
          id: "nats",
          title: "NATS JetStream",
          summary: "Light, with replay – a smaller community",
        },
      ],
    },
    emptyState: {
      ...D.emptyState,
      taskId: "dashboard",
      options: [
        {
          id: "illustration",
          title: "Illustration",
          wireframe: O.illustration,
        },
        {
          id: "checklist",
          title: "Setup checklist",
          wireframe: O.checklist,
          recommended: true,
        },
        {
          id: "sample",
          title: "Sample data",
          wireframe: O.sample,
        },
      ],
    },
    weekly: {
      ...D.weekly,
      taskId: "weekly",
      facts: [
        {
          label: "To",
          value: "Dana Reyes, Northwind",
        },
        {
          label: "Subject",
          value: "Week 45: ingest is live, dashboard in review",
        },
        {
          label: "Body",
          value: "Ingest runs on staging and took Tuesday's spike without losing an event…",
        },
      ],
    },
  },
  he = {
    queue: (e, t) =>
      typeof e == "object" && e.option
        ? {
            text: `Going with ${t} – deploying to staging now. I'll run the smoke test and tell you here when it's green.`,
            task: {
              status: "Deploying to staging",
              steps: {
                done: 3,
                total: 4,
              },
            },
          }
        : {
            text: `Got it – “${t}”. I'll hold the deploy until that's settled and come back if I need more.`,
          },
    "empty-state": (e, t) =>
      typeof e == "object" && e.option
        ? {
            text: `${t} it is – I'll build it into the dashboard and show you the first version here.`,
            task: {
              status: "Building the empty state",
              steps: {
                done: 2,
                total: 3,
              },
            },
          }
        : {
            text: `Noted – “${t}”. I'll draw that one and bring it back to you.`,
          },
    weekly: (e) =>
      e === "approve"
        ? {
            text: "Sent to Dana. I'll tell you here when she answers.",
            task: {
              status: "Sent to Northwind",
              done: true,
              steps: {
                done: 3,
                total: 3,
              },
            },
          }
        : e === "decline"
          ? {
              text: "Okay, it stays a draft. Tell me what to change and I'll redo it.",
              task: {
                status: "Waiting for your changes",
              },
            }
          : {
              text: "Got it – I'll change the draft and ask you again before it goes out.",
              task: {
                status: "Redrafting",
              },
            },
  },
  ge = {
    ingest: {
      goal: "Take in Northwind's order events and keep a day of them to replay after a bad deploy.",
      project: "Northwind",
      started: "Mon, Nov 3",
      steps: [
        {
          label: "Draft the event schema",
          done: true,
        },
        {
          label: "Load test at 20k a minute",
          done: true,
        },
        {
          label: "Pick a queue",
        },
        {
          label: "Deploy to staging",
        },
      ],
      history: [
        "Asked you which queue to use",
        "Load test passed at 20k events a minute",
        "Wrote the design doc and the event schema",
      ],
      artifacts: ["ingest-design.md", "load-test-results.csv", "event-schema.json", "deploy.yaml"],
      decided: [
        {
          question: "Which format for the events?",
          answer: "JSON with a version field",
          at: T(4200),
        },
      ],
    },
    dashboard: {
      goal: "A usage dashboard Northwind's team opens every morning.",
      project: "Northwind",
      started: "Tue, Oct 28",
      steps: [
        {
          label: "Usage page",
          done: true,
        },
        {
          label: "Empty state",
        },
        {
          label: "Alerts page",
        },
      ],
      history: [
        "Drew three empty states for you to pick from",
        "Usage page shipped with daily bars",
        "Northwind opened it 31 times this week",
      ],
      decided: [
        {
          question: "Which chart for the usage page?",
          answer: "Bars",
          at: T(2940),
        },
      ],
    },
    weekly: {
      goal: "Tell Northwind what shipped this week and what needs their answer.",
      project: "Northwind",
      started: "Today",
      steps: [
        {
          label: "Collect merged work",
          done: true,
        },
        {
          label: "Draft the email",
          done: true,
        },
        {
          label: "Send it",
        },
      ],
      history: ["Drafted the email for you to approve", "Collected 14 merged changes from this week"],
    },
    api: {
      goal: "Move every client from the v1 API to v2 without breaking a running integration.",
      project: "Platform",
      started: "Mon, Oct 20",
      steps: [
        {
          label: "Ship v2",
          done: true,
        },
        {
          label: "Move our own apps",
        },
        {
          label: "Decide on the v1 end date",
        },
        {
          label: "Write to the clients",
        },
      ],
      history: ["Moving our own apps to v2", "v2 shipped", "Two clients still call v1 – about 4% of traffic"],
    },
    auth: {
      goal: "One sign-in flow for web and mobile before the demo.",
      project: "Platform",
      started: "Fri, Oct 24",
      steps: [
        {
          label: "Refactor",
          done: true,
        },
        {
          label: "Merge",
          done: true,
        },
      ],
      history: ["Deployed to staging before the demo", "Merged into main – 41 files, all checks green"],
      decided: [
        {
          question: "Merge the auth refactor before the demo?",
          answer: "Approved",
          at: T(1740),
        },
      ],
    },
    usage: {
      goal: "Show Northwind their daily usage, one bar per day.",
      project: "Northwind",
      started: "Tue, Oct 28",
      steps: [
        {
          label: "Query",
          done: true,
        },
        {
          label: "Chart",
          done: true,
        },
        {
          label: "Ship",
          done: true,
        },
      ],
      history: ["Shipped to Northwind", "Daily bars, as you picked"],
      decided: [
        {
          question: "Which chart for the usage page?",
          answer: "Bars",
          at: T(2940),
        },
      ],
    },
    docs: {
      goal: "A docs site for the eval kit, ready before the launch.",
      project: "Evalkit",
      started: "Mon, Nov 2",
      steps: [
        {
          label: "Structure",
          done: true,
        },
        {
          label: "Guides",
          done: true,
        },
        {
          label: "Publish",
          done: true,
        },
      ],
      history: ["Published with four guides", "Structure agreed in the thread"],
    },
  },
  A = (e, t, n, r) => ({
    id: e,
    label: t,
    icon: r,
    status: "done",
    ms: n,
  }),
  j = () => [
    {
      id: "h1",
      role: "user",
      at: T(230),
      text: "Morning. Northwind first this week – the ingest pipeline, the client dashboard and the weekly update. Keep the API migration moving on the side.",
    },
    {
      id: "h2",
      role: "agent",
      at: T(229),
      parts: [
        {
          kind: "tools",
          id: "h2-tools",
          tools: [
            A("a", "Read the Northwind brief", 800, File02Icon),
            A("b", "Looked through the open tasks", 1400, CheckListIcon),
            A("c", "Read last week's thread", 2100, Message01Icon),
          ],
        },
        {
          kind: "text",
          text: "On it. I split it into four tasks and started them side by side – you'll only hear from me when something needs a decision.",
        },
        {
          kind: "task",
          task: E.dashboard,
        },
        {
          kind: "task",
          task: E.api,
        },
      ],
    },
    {
      id: "h3",
      role: "user",
      at: T(70),
      text: "How did the ingest load test go?",
    },
    {
      id: "h4",
      role: "agent",
      at: T(69),
      parts: [
        {
          kind: "tools",
          id: "h4-tools",
          tools: [
            A("a", "Read load-test-results.csv", 600, File02Icon),
            A("b", "Compared it with last week's run", 1100, Search01Icon),
          ],
        },
        {
          kind: "text",
          text: "It passed at 20k events a minute: p95 stayed under 100 ms and errors at 0.02%. Past 30k it starts to fall behind – well above Northwind's bursts.",
        },
        {
          kind: "artifacts",
          names: ["load-test-results.csv", "ingest-design.md"],
        },
      ],
    },
  ],
  _e = () => [
    {
      id: "w1",
      role: "agent",
      at: T(42),
      parts: [
        {
          kind: "text",
          text: "While you were out: the auth refactor is merged and on staging, the usage page shipped to Northwind, and the Evalkit docs are published.",
        },
        {
          kind: "task",
          task: E.auth,
        },
        {
          kind: "task",
          task: E.usage,
        },
        {
          kind: "task",
          task: E.docs,
        },
      ],
    },
    {
      id: "w2",
      role: "agent",
      at: T(18),
      parts: [
        {
          kind: "text",
          text: "Two things need you before I can go on.",
        },
        {
          kind: "decision",
          ask: D.emptyState,
        },
        {
          kind: "decision",
          ask: D.weekly,
        },
      ],
    },
  ],
  M = "Good. Get ingest onto staging today – and tell me what you need from me.",
  N = [
    {
      id: "t1",
      label: "Read ingest-design.md",
      icon: File02Icon,
      ms: 1200,
    },
    {
      id: "t2",
      label: "Checked the staging cluster",
      icon: de,
      ms: 2600,
    },
    {
      id: "t3",
      label: "Compared Kafka, SQS and a Postgres queue",
      icon: Search01Icon,
      ms: 4200,
    },
  ],
  ve = "Staging is ready and the load test holds. One thing I can't decide for you: which queue the service runs on.",
  P = " Kafka keeps a day of events to replay after a bad deploy; SQS is less to run but can't replay. I'd pick Kafka.",
  ye = "Once you've picked, I'll deploy to staging and run the smoke test. The deploy plan is ready:",
  be = "Push the deploy to after lunch, and send Dana the canary numbers once they're in.",
  xe = {
    "ingest-design.md": {
      updated: "Updated 2h ago",
      doc: {
        title: "Ingest service – design",
        paragraphs: [
          "Order events come in from three shops. The service takes them in, checks them against the schema and hands them to the pipeline.",
        ],
        bullets: [
          "Bursts up to 20k events a minute",
          "Retries with backoff, then a dead letter",
          "A day of events kept for replays",
        ],
      },
    },
    "load-test-results.csv": {
      updated: "Updated yesterday",
      table: [
        ["Events / min", "p50", "p95", "p99", "Errors", "CPU"],
        ["5,000", "21 ms", "38 ms", "61 ms", "0", "18%"],
        ["10,000", "27 ms", "52 ms", "88 ms", "0", "31%"],
        ["20,000", "41 ms", "96 ms", "180 ms", "0.02%", "58%"],
        ["30,000", "160 ms", "410 ms", "1,240 ms", "1.8%", "94%"],
      ],
    },
    "deploy.yaml": {
      updated: "Updated 1h ago",
      code: "service: ingest\nimage: northwind/ingest:1.8.2\nreplicas: 3\nqueue: kafka   # waiting on your pick\nrollout:\n  strategy: canary\n  steps: [10, 50, 100]\n  pause: 10m",
    },
    "event-schema.json": {
      updated: "Updated Mon",
      code: '{\n  "id": "evt_…",\n  "type": "order.created",\n  "shop": "northwind-eu",\n  "at": "2026-11-06T09:41:00Z",\n  "total": { "amount": 129.0, "currency": "EUR" }\n}',
    },
  },
  Se = (e, t) => ({
    id: e,
    title: e,
    source: t,
    mark: fileGlyph(e),
    artifact: e,
  }),
  Ce = [
    Se("deploy.yaml", "Ingest pipeline"),
    Se("load-test-results.csv", "Ingest pipeline"),
    Se("ingest-design.md", "Ingest pipeline"),
  ],
  we = {
    title: "Today",
    orchestrator: "Orchestrator",
    conversation: "Conversation",
    emptyTitle: "No chats yet",
    emptyText: "Start a chat with the orchestrator – what it does and makes shows up here as it goes.",
    emptyAction: "Start a chat",
    placeholder: "Ask for anything…",
    listening: "Listening…",
    transcribing: "Transcribing…",
    send: "Send",
    stop: "Stop",
    attach: "Attach",
    uploadFile: "Upload a file",
    photoVideo: "Photo or video",
    dictate: "Dictate",
    dictateDone: "Done",
    dictateDiscard: "Discard",
    needsYou: "Needs you",
    decide: "Decide",
    open: "Open",
    retry: "Retry",
    retryNow: "Retry now",
    stopped: "Stopped",
    waiting: "Waiting to send",
    sending: "Sending…",
    failedSend: "Couldn't send",
    offline: "Connection lost – reconnecting…",
    reconnecting: "Reconnecting…",
    backOnline: "Back online",
    uploadFailed: "Upload failed",
    pausedOffline: "Paused – offline",
    savedOffline: "Saved – will transcribe when you're back online",
    voiceNote: "Voice note",
    away: "While you were away",
    markRead: "Mark as read",
    openTasks: "Open Tasks",
    openInbox: "Open Inbox",
    jump: "Jump to latest",
    answerOwn: "Something else…",
    later: "Later",
    show: "Show",
    recommended: "Recommended",
    approve: "Approve",
    decline: "Decline",
    approved: "Approved",
    declined: "Declined",
    asked: "Asked",
    answeredBelow: "answered below",
    waitingOnYou: "waiting",
    answered: "Answered",
    showInTasks: "Show in Tasks",
    steps: "Steps",
    happened: "What happened so far",
    artifacts: "Artifacts",
    decided: "Decided",
    waitUploads: "Waiting for the upload to finish",
    fixUploads: "Retry or remove the failed upload first",
  },
  F = new Intl.NumberFormat("en"),
  Te = new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
  }),
  Ee = (e) => `${(e / 1e3).toFixed(1)}s`,
  De = (e) => `${Math.floor(e / 60)}:${String(Math.floor(e % 60)).padStart(2, "0")}`,
  Oe = (e) =>
    e >= 1e6 ? `${(e / 1e6).toFixed(e >= 1e7 ? 0 : 1)} MB` : e >= 1e3 ? `${Math.round(e / 1e3)} KB` : `${e} B`,
  I = (e, t, n = `${t}s`) => `${F.format(e)} ${e === 1 ? t : n}`,
  L = () => Math.random().toString(36).slice(2, 9),
  ke = (e) => new Promise((t) => window.setTimeout(t, e)),
  Ae = (e) => !!e && (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement || e.isContentEditable),
  je = () => typeof window < "u" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  Me = (e, t = "") =>
    t.startsWith("video/") || /\.(mov|mp4|webm|m4v)$/i.test(e)
      ? "video"
      : t.startsWith("image/") || /\.(png|jpe?g|gif|webp|heic)$/i.test(e)
        ? "image"
        : "file",
  Ne = (e, t) =>
    t || e >= 1
      ? "var(--th-c-blue)"
      : e <= 0.25
        ? "var(--th-c-orange)"
        : e <= 0.5
          ? "var(--th-c-amber)"
          : "var(--th-c-teal)",
  R = (e, t, n) => {
    e && (e.state.tabs.length === 0 ? e.state.openIn(e.state.openNew(), t, n) : e.open(t, n));
  },
  Pe = (e, t, n, r) =>
    e.map((e) => {
      if (e.id !== t || e.role !== "agent") return e;
      let i = e.parts[e.parts.length - 1];
      return r || i?.kind !== "text"
        ? {
            ...e,
            parts: [
              ...e.parts,
              {
                kind: "text",
                text: n.trimStart(),
              },
            ],
          }
        : {
            ...e,
            parts: [
              ...e.parts.slice(0, -1),
              {
                kind: "text",
                text: i.text + n,
              },
            ],
          };
    }),
  z = (e, t, n) => e.map((e) => (e.id === t && e.role === "agent" ? n(e) : e)),
  B = (e, t) => ({
    ...e,
    parts: e.parts.map((e) =>
      e.kind === "tools"
        ? {
            ...e,
            tools: e.tools.map(t),
          }
        : e,
    ),
  }),
  V = (e = {}) => [
    {
      wait: 900,
    },
    {
      apply: (e) => [
        ...e,
        {
          id: "s1",
          role: "user",
          at: Date.now(),
          text: M,
        },
      ],
    },
    {
      wait: 700,
    },
    {
      apply: (e) => [
        ...e,
        {
          id: "s2",
          role: "agent",
          at: Date.now(),
          streaming: true,
          parts: [
            {
              kind: "tools",
              id: "s2-tools",
              tools: N.map((e) => ({
                id: e.id,
                label: e.label,
                icon: e.icon,
                status: "running",
                startedAt: Date.now(),
              })),
            },
          ],
        },
      ],
    },
    ...N.flatMap((e, t) => [
      {
        wait: e.ms - (N[t - 1]?.ms ?? 0),
      },
      {
        apply: (t) =>
          z(t, "s2", (t) =>
            B(t, (t) =>
              t.id === e.id
                ? {
                    ...t,
                    status: "done",
                    ms: e.ms,
                  }
                : t,
            ),
          ),
      },
    ]),
    {
      wait: 900,
    },
    {
      stream: {
        id: "s2",
        text: ve,
      },
    },
    ...(e.onStream
      ? [
          {
            run: e.onStream,
          },
        ]
      : []),
    {
      mark: "mid",
    },
    {
      stream: {
        id: "s2",
        text: P,
        append: true,
      },
    },
    {
      wait: 300,
    },
    {
      apply: (e) =>
        z(e, "s2", (e) => ({
          ...e,
          parts: [
            ...e.parts,
            {
              kind: "task",
              task: E.ingest,
            },
          ],
        })),
    },
    {
      wait: 500,
    },
    {
      apply: (e) =>
        z(e, "s2", (e) => ({
          ...e,
          parts: [
            ...e.parts,
            {
              kind: "decision",
              ask: D.queue,
            },
          ],
        })),
    },
    ...(e.dock
      ? [
          {
            run: () => e.dock?.(k.queue),
          },
        ]
      : []),
    {
      wait: 500,
    },
    {
      stream: {
        id: "s2",
        text: ye,
      },
    },
    {
      wait: 200,
    },
    {
      apply: (e) =>
        z(e, "s2", (e) => ({
          ...e,
          parts: [
            ...e.parts,
            {
              kind: "artifacts",
              names: ["deploy.yaml", "ingest-design.md"],
            },
          ],
        })),
    },
    {
      apply: (e) =>
        z(e, "s2", (e) => ({
          ...e,
          streaming: false,
        })),
    },
  ],
  H = (e, t, n) => {
    let r = e;
    for (let e = 0; e < t.length; e++) {
      let i = t[e];
      if ("mark" in i && i.mark === n) return [r, t.slice(e + 1)];
      "apply" in i ? (r = i.apply(r)) : "stream" in i && (r = Pe(r, i.stream.id, i.stream.text, !i.stream.append));
    }
    return [r, []];
  },
  Fe = () => {
    let e = `r-${L()}`;
    return [
      {
        wait: 500,
      },
      {
        apply: (t) => [
          ...t,
          {
            id: e,
            role: "agent",
            at: Date.now(),
            streaming: true,
            parts: [
              {
                kind: "tools",
                id: `${e}-tools`,
                tools: [
                  {
                    id: "a",
                    label: "Read the thread",
                    icon: Message01Icon,
                    status: "running",
                    startedAt: Date.now(),
                  },
                  {
                    id: "b",
                    label: "Checked the open tasks",
                    icon: CheckListIcon,
                    status: "running",
                    startedAt: Date.now(),
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        wait: 900,
      },
      {
        apply: (t) =>
          z(t, e, (e) =>
            B(e, (e) =>
              e.id === "a"
                ? {
                    ...e,
                    status: "done",
                    ms: 900,
                  }
                : e,
            ),
          ),
      },
      {
        wait: 800,
      },
      {
        apply: (t) =>
          z(t, e, (e) =>
            B(e, (e) =>
              e.id === "b"
                ? {
                    ...e,
                    status: "done",
                    ms: 1700,
                  }
                : e,
            ),
          ),
      },
      {
        wait: 700,
      },
      {
        stream: {
          id: e,
          text: "Noted – I've added it to the Ingest pipeline and I'll keep going. You'll hear from me here only if something needs a decision.",
        },
      },
      {
        apply: (t) =>
          z(t, e, (e) => ({
            ...e,
            streaming: false,
          })),
      },
    ];
  },
  Ie = (e, t) => {
    let n = j(),
      [r] = H(n, V());
    switch (e) {
      case "live":
        return {
          list: n,
          ops: V({
            dock: t.dock,
          }),
        };
      case "decision":
        return {
          list: r,
          ops: [],
          decisions: [k.queue, k.weekly],
        };
      case "scrolled":
        return {
          list: [...n, ..._e()],
          ops: V({
            onStream: t.onStream,
            dock: t.dock,
          }),
          decisions: [k.emptyState, k.weekly],
          folded: true,
        };
      case "offline": {
        let [e, r] = H(
          n,
          V({
            dock: t.dock,
          }),
          "mid",
        );
        return {
          list: [
            ...e,
            {
              id: "q1",
              role: "user",
              at: Date.now(),
              text: "Use Kafka if replay holds up – I'll confirm after lunch.",
              status: "queued",
            },
          ],
          ops: r,
          offline: true,
          uploads: [
            {
              id: "v1",
              name: "Voice note",
              kind: "voice",
              size: 19e4,
              seconds: 12,
              progress: 1,
              state: "waiting",
            },
          ],
        };
      }
      case "uploading":
        return {
          list: r,
          ops: [],
          draft: "Here's the standup recording – pull out the decisions and file them.",
          decisions: [k.queue],
          folded: true,
          uploads: [
            {
              id: "u1",
              name: "standup-nov-7.mov",
              kind: "video",
              size: 482e5,
              progress: 0.22,
              state: "uploading",
            },
            {
              id: "u2",
              name: "q4-metrics.csv",
              kind: "file",
              size: 182e3,
              progress: 0.4,
              state: "failed",
            },
          ],
        };
      case "dictating":
        return {
          list: r,
          ops: [],
          recording: true,
          decisions: [k.queue],
          folded: true,
        };
      case "away":
        return {
          list: [...n, ..._e()],
          ops: [],
          lastSeen: T(60),
          decisions: [k.emptyState, k.weekly],
        };
      case "error":
        return {
          list: [
            ...r.map((e) => {
              if (e.id !== "s2" || e.role !== "agent") return e;
              let t = e.parts.find((e) => e.kind === "tools");
              return {
                ...e,
                parts: [
                  ...(t
                    ? [
                        B(
                          {
                            ...e,
                            parts: [t],
                          },
                          (e) =>
                            e.id === "t2"
                              ? {
                                  ...e,
                                  status: "failed",
                                  ms: 3e4,
                                  error: "Timed out after 30s",
                                }
                              : e,
                        ).parts[0],
                      ]
                    : []),
                  {
                    kind: "error",
                    text: "Couldn't reach the staging cluster – the check timed out after 30 seconds.",
                    retry: true,
                  },
                ],
              };
            }),
            {
              id: "f1",
              role: "user",
              at: Date.now(),
              text: "Also send Dana the load test numbers.",
              status: "failed",
            },
          ],
          ops: [],
        };
      default:
        return {
          list: [...n, ..._e()],
          ops: [],
          decisions: [k.emptyState, k.weekly],
        };
    }
  },
  Le = 3e6,
  Re = [5, 10, 20, 30],
  ze = 22;
function AgentThread({
  workspace: e = "Fieldwork",
  messages: t,
  onSend: r,
  onStop: i,
  onRetry: a,
  connection: s,
  onReconnect: c,
  lastSeen: l,
  awayAfter: d = 5,
  onMarkRead: f,
  running: h = {
    running: 9,
    needs: 5,
  },
  decisions: _,
  onDecide: ee,
  onLater: v,
  tasks: te,
  onOpenTask: y,
  onShowTask: ie,
  onOpenInbox: b,
  artifacts: x = xe,
  openArtifacts: ae = [],
  models: oe = [],
  suggested: ce,
  upload: ue,
  transcribe: de,
  simulate: fe,
  loading: T = false,
  empty: E = false,
  labels: D = {},
  onNavigate: O,
  ...k
}) {
  let A = {
      ...we,
      ...D,
    },
    j = t !== undefined,
    _e = useRef(null),
    M = useRef(null),
    N = useRef(null),
    ve = useRef(null),
    P = useRef(null),
    ye = useRef(() => {}),
    Te = useRef(() => {}),
    Ee = useRef(null),
    Oe = useRef(null),
    Ne = useRef(null),
    [R] = useState(() =>
      Ie(fe, {
        onStream: () => ye.current(),
        dock: (e) => Te.current(e),
      }),
    ),
    [V, H] = useState(t ?? R.list);
  useEffect(() => {
    t && H(t);
  }, [t]);
  let [Be, U] = useState(R.draft ?? ""),
    [W, G] = useState(T ? [] : (R.uploads ?? [])),
    [K, Ve] = useState(R.recording && !T ? Date.now() : null),
    [He, qe] = useState(() =>
      Array.from(
        {
          length: 56,
        },
        () => 0.12,
      ),
    ),
    [Je, Ye] = useState(() => Date.now()),
    [Xe, Ze] = useState(""),
    q = (e) => {
      (Ze(""), window.setTimeout(() => Ze(e), 30));
    },
    [et, rt] = useState(() => typeof navigator > "u" || navigator.onLine),
    [it, ot] = useState(!!R.offline && !T),
    [J, ut] = useState(false),
    [dt, ft] = useState(0),
    [pt, mt] = useState(Re[0]),
    [ht, gt] = useState(false);
  useEffect(() => {
    let e = () => rt(true),
      t = () => rt(false);
    return (
      window.addEventListener("online", e),
      window.addEventListener("offline", t),
      () => {
        (window.removeEventListener("online", e), window.removeEventListener("offline", t));
      }
    );
  }, []);
  let Y = s ?? (it || !et ? "offline" : "online"),
    _t = Y === "offline" && J ? "reconnecting" : Y,
    X = _t === "online",
    vt = useRef(X);
  vt.current = X;
  let yt = (e) => {
    J ||
      (ut(true),
      s && c?.(),
      window.setTimeout(() => {
        if ((ut(false), !s && it && e)) return ot(false);
        if (!s && !it && navigator.onLine) return rt(true);
        ft((e) => e + 1);
      }, 1100));
  };
  useEffect(() => {
    if (Y !== "offline" || J || T) return;
    mt(Re[Math.min(dt, Re.length - 1)]);
    let e = window.setInterval(() => mt((e) => e - 1), 1e3);
    return () => window.clearInterval(e);
  }, [Y, J, dt, T]);
  let bt = useRef(yt);
  ((bt.current = yt),
    useEffect(() => {
      Y === "offline" && !J && pt <= 0 && bt.current(false);
    }, [pt, Y, J]));
  let xt = useRef(X);
  useEffect(() => {
    let e = xt.current;
    if (((xt.current = X), !X)) {
      e && q(A.offline);
      return;
    }
    if (e) return;
    (ft(0), gt(true));
    let t = window.setTimeout(() => gt(false), 1800),
      n = V.filter((e) => e.role === "user" && e.status === "queued");
    return (
      n.length &&
        (H((e) =>
          e.map((e) =>
            e.role === "user" && e.status === "queued"
              ? {
                  ...e,
                  status: "sending",
                }
              : e,
          ),
        ),
        window.setTimeout(() => {
          (H((e) =>
            e.map((e) =>
              e.role === "user" && e.status === "sending" && n.some((t) => t.id === e.id)
                ? {
                    ...e,
                    status: "sent",
                  }
                : e,
            ),
          ),
            n.forEach(Nt));
        }, 600)),
      W.filter((e) => e.state === "waiting").forEach(cn),
      () => window.clearTimeout(t)
    );
  }, [X]);
  let St = useRef(false),
    Ct = useRef(0),
    wt = useRef(false),
    Tt = useRef([]),
    Et = (e) => {
      if (wt.current) {
        Tt.current.push(e);
        return;
      }
      wt.current = true;
      let t = ++Ct.current,
        n = () => St.current && t === Ct.current,
        r = async () => {
          for (; !vt.current;) if ((await ke(120), !n())) return false;
          return n();
        };
      (async () => {
        await ke(0);
        for (let t of e) {
          if (!(await r())) return;
          if ("wait" in t) {
            let e = t.wait;
            for (; e > 0;) {
              if ((await ke(40), !n())) return;
              vt.current && (e -= 40);
            }
          } else if ("apply" in t) H(t.apply);
          else if ("run" in t) t.run();
          else if ("stream" in t) {
            let e = t.stream.text.match(/\s*\S+/g) ?? [];
            for (let n = 0; n < e.length;) {
              if (!(await r())) return;
              let i = n % 4 == 0 ? 2 : 1,
                a = e.slice(n, n + i).join(""),
                o = n === 0 && !t.stream.append;
              ((n += i), H((e) => Pe(e, t.stream.id, a, o)), await ke(je() ? 20 : 60));
            }
          }
        }
        if (!n()) return;
        wt.current = false;
        let t = Tt.current.shift();
        t && Et(t);
      })();
    },
    Dt = useRef(Et);
  Dt.current = Et;
  let Ot = useRef(T);
  Ot.current = T;
  let kt = useRef(false);
  useEffect(() => {
    if (!T)
      return (
        (St.current = true),
        j || (kt.current && H(R.list), R.ops.length && Dt.current(R.ops)),
        (kt.current = true),
        R.uploads && G((e) => (e.length ? e : R.uploads)),
        R.recording && Ve((e) => e ?? Date.now()),
        R.offline && ot(true),
        () => {
          ((St.current = false), Ct.current++, (wt.current = false), (Tt.current = []));
        }
      );
  }, [T]);
  let At = !T && V.some((e) => e.role === "agent" && e.streaming),
    jt =
      !T &&
      V.some(
        (e) =>
          e.role === "agent" && e.parts.some((e) => e.kind === "tools" && e.tools.some((e) => e.status === "running")),
      );
  useEffect(() => {
    if (!jt) return;
    let e = window.setInterval(() => Ye(Date.now()), 100);
    return () => window.clearInterval(e);
  }, [jt]);
  let Mt = useRef(new Map()),
    Nt = (e) => {
      if (e.answer) {
        let t = Mt.current.get(e.id);
        (Mt.current.delete(e.id), t && !j && Dt.current(t));
        return;
      }
      (r?.(e.text, e.attachments ?? []), j || Dt.current(Fe()));
    },
    Pt = () => {
      (Ct.current++,
        (wt.current = false),
        (Tt.current = []),
        H((e) =>
          e.map((e) =>
            e.role === "agent" && e.streaming
              ? {
                  ...B(e, (e) =>
                    e.status === "running"
                      ? {
                          ...e,
                          status: "stopped",
                          ms: Date.now() - (e.startedAt ?? Date.now()),
                        }
                      : e,
                  ),
                  streaming: false,
                  stopped: true,
                }
              : e,
          ),
        ),
        i?.(),
        q(A.stopped));
    },
    Ft = (e) => {
      a?.(e);
      let t = V.find((t) => t.id === e);
      if (!t) return;
      if (t.role === "user") {
        let n = {
          ...t,
          status: X ? "sending" : "queued",
        };
        (H((t) => t.map((t) => (t.id === e ? n : t))),
          X &&
            window.setTimeout(() => {
              (H((t) =>
                t.map((t) =>
                  t.id === e && t.role === "user"
                    ? {
                        ...t,
                        status: "sent",
                      }
                    : t,
                ),
              ),
                Nt(n));
            }, 600));
        return;
      }
      if (j) return;
      let n = t.parts.flatMap((e) =>
        e.kind === "tools" ? e.tools.filter((e) => e.status === "failed").map((e) => e.id) : [],
      );
      (H((t) =>
        z(t, e, (e) => ({
          ...B(
            {
              ...e,
              parts: e.parts.filter((e) => e.kind !== "error"),
            },
            (e) =>
              n.includes(e.id)
                ? {
                    ...e,
                    status: "running",
                    error: undefined,
                    startedAt: Date.now(),
                  }
                : e,
          ),
          streaming: true,
        })),
      ),
        Dt.current([
          {
            wait: 1600,
          },
          {
            apply: (t) =>
              z(t, e, (e) =>
                B(e, (e) =>
                  n.includes(e.id)
                    ? {
                        ...e,
                        status: "done",
                        ms: 1600,
                      }
                    : e,
                ),
              ),
          },
          {
            wait: 500,
          },
          {
            stream: {
              id: e,
              text: "The staging cluster answers again – the check passed, so we're good to deploy once you've picked a queue.",
            },
          },
          {
            apply: (t) =>
              z(t, e, (e) => ({
                ...e,
                streaming: false,
              })),
          },
        ]));
    },
    It = useRef(true),
    [Lt, Rt] = useState(true),
    [zt, Bt] = useState(0),
    [Vt, Ht] = useState(0),
    Ut = useRef(0),
    Wt = useRef(0),
    Gt = (e) => {
      ((It.current = e), Rt(e), e ? Ht(0) : (Ut.current = M.current?.scrollHeight ?? 0));
    },
    Kt = () => {
      let e = M.current;
      e && Bt(e.scrollHeight - e.scrollTop - e.clientHeight);
    },
    qt = () => {
      let e = M.current;
      if (!e) return;
      let t = e.scrollHeight - e.scrollTop - e.clientHeight;
      (Bt(t), t < 40 ? It.current || Gt(true) : It.current && Date.now() - Wt.current < 700 && Gt(false));
    },
    Jt = () => {
      Wt.current = Date.now();
    },
    Yt = () => {
      Gt(true);
      let e = M.current;
      e?.scrollTo({
        top: e.scrollHeight,
        behavior: je() ? "auto" : "smooth",
      });
    },
    Xt = useRef(Yt);
  ((Xt.current = Yt),
    (ye.current = () => {
      let e = M.current;
      e && (Gt(false), (e.scrollTop = Math.max(0, e.scrollHeight - e.clientHeight - 440)));
    }),
    useLayoutEffect(() => {
      let e = M.current,
        t = N.current;
      if (!e || !t) return;
      let n = new ResizeObserver(() => {
        Ot.current ||
          (It.current
            ? (e.scrollTop = e.scrollHeight)
            : Ht(Math.max(0, Math.round((e.scrollHeight - Ut.current) / ze))),
          Kt());
      });
      return (n.observe(t), n.observe(e), () => n.disconnect());
    }, []));
  let [Zt, Qt] = useState(l ?? R.lastSeen);
  (useEffect(() => {
    l !== undefined && Qt(l);
  }, [l]),
    useEffect(() => {
      let e = 0,
        t = () => {
          document.hidden ? (e = Date.now()) : e && Date.now() - e >= d * 6e4 && Qt(e);
        };
      return (
        document.addEventListener("visibilitychange", t),
        () => document.removeEventListener("visibilitychange", t)
      );
    }, [d]));
  let $t = Zt === undefined ? -1 : V.findIndex((e) => e.at > Zt);
  useLayoutEffect(() => {
    let e = M.current,
      t = ve.current;
    !e ||
      !t ||
      $t < 0 ||
      T ||
      ((e.scrollTop = Math.max(0, t.offsetTop - 20)),
      e.scrollHeight - e.scrollTop - e.clientHeight > 40 && Gt(false),
      Kt());
  }, [Zt, T]);
  let en = () => {
      (Qt(undefined),
        f?.(),
        q("Marked as read"),
        window.requestAnimationFrame(() =>
          P.current?.focus({
            preventScroll: true,
          }),
        ));
    },
    tn = useRef(new Map()),
    nn = (e) => {
      if (!ue || !e.file) return;
      let t = new AbortController();
      (tn.current.set(e.id, t),
        ue(
          e.file,
          (t) =>
            G((n) =>
              n.map((n) =>
                n.id === e.id
                  ? {
                      ...n,
                      progress: Math.min(1, t),
                    }
                  : n,
              ),
            ),
          t.signal,
        )
          .then(() =>
            G((t) =>
              t.map((t) =>
                t.id === e.id
                  ? {
                      ...t,
                      progress: 1,
                      state: "done",
                    }
                  : t,
              ),
            ),
          )
          .catch(() => {
            t.signal.aborted ||
              (G((t) =>
                t.map((t) =>
                  t.id === e.id
                    ? {
                        ...t,
                        state: "failed",
                      }
                    : t,
                ),
              ),
              q(`${A.uploadFailed}: ${e.name}`));
          }));
    },
    rn = !T && !ue && W.some((e) => e.state === "uploading" || e.state === "paused");
  useEffect(() => {
    if (!rn) return;
    let e = window.setInterval(() => {
      G((e) =>
        e.map((e) => {
          if (e.state === "paused")
            return vt.current
              ? {
                  ...e,
                  state: "uploading",
                }
              : e;
          if (e.state !== "uploading") return e;
          if (!vt.current)
            return {
              ...e,
              state: "paused",
            };
          let t = Math.min(1, e.progress + ((Le * 0.2) / Math.max(e.size, 1)) * (0.6 + Math.random() * 0.8));
          return t >= 1
            ? {
                ...e,
                progress: 1,
                state: "done",
              }
            : {
                ...e,
                progress: t,
              };
        }),
      );
    }, 200);
    return () => window.clearInterval(e);
  }, [rn]);
  let an = (e) => {
      if (!e?.length) return;
      let t = [...e].map((e) => ({
        id: L(),
        name: e.name,
        size: e.size,
        kind: Me(e.name, e.type),
        file: e,
        progress: 0,
        state: X ? "uploading" : "paused",
      }));
      (G((e) => [...e, ...t]), t.forEach(nn), P.current?.focus());
    },
    on = (e) => {
      (tn.current.get(e)?.abort(), tn.current.delete(e), G((t) => t.filter((t) => t.id !== e)));
    },
    sn = (e) => {
      let t = W.find((t) => t.id === e);
      if (!t) return;
      let n = {
        ...t,
        progress: 0,
        state: X ? "uploading" : "paused",
      };
      (G((t) => t.map((t) => (t.id === e ? n : t))), nn(n));
    };
  useEffect(() => {
    if (K === null || T) return;
    let e = 0,
      t = window.setInterval(
        () => {
          e += 0.35;
          let t = 0.35 + 0.35 * Math.abs(Math.sin(e)) + Math.random() * 0.3;
          qe((e) => [...e.slice(1), Math.min(1, t * (Math.random() > 0.12 ? 1 : 0.2))]);
        },
        je() ? 400 : 90,
      );
    return () => window.clearInterval(t);
  }, [K, T]);
  let cn = (e) => {
      (G((t) =>
        t.map((t) =>
          t.id === e.id
            ? {
                ...t,
                state: "transcribing",
              }
            : t,
        ),
      ),
        (de ? de(e) : ke(1e3).then(() => be))
          .then((t) => {
            (U((e) => (e.trim() ? `${e.trimEnd()} ${t}` : t)), G((t) => t.filter((t) => t.id !== e.id)));
          })
          .catch(() =>
            G((t) =>
              t.map((t) =>
                t.id === e.id
                  ? {
                      ...t,
                      state: "waiting",
                    }
                  : t,
              ),
            ),
          ));
    },
    ln = (e) => {
      if (K === null) return;
      let t = Math.max(1, Math.round((Date.now() - K) / 1e3));
      if ((Ve(null), window.requestAnimationFrame(() => P.current?.focus()), !e)) return q("Discarded");
      let n = {
        id: L(),
        name: A.voiceNote,
        kind: "voice",
        size: t * 16e3,
        seconds: t,
        progress: 1,
        state: X ? "transcribing" : "waiting",
      };
      (G((e) => [...e, n]), X ? cn(n) : q(A.savedOffline));
    },
    [Z, un] = useState(_ ?? R.decisions ?? []);
  useEffect(() => {
    _ && un(_);
  }, [_]);
  let [dn, fn] = useState(null),
    [pn, mn] = useState(!!R.folded),
    [hn, gn] = useState({}),
    [_n, vn] = useState(0),
    [yn, bn] = useState(te ?? ge);
  useEffect(() => {
    te && bn(te);
  }, [te]);
  let Q = Z.find((e) => e.id === dn) ?? Z[0] ?? null;
  Te.current = (e) => {
    (un((t) => (t.some((t) => t.id === e.id) ? t : [...t, e])), fn(e.id), mn(false), q(`${A.needsYou}: ${e.question}`));
  };
  let xn = (e) =>
      Z.length
        ? (e && Z.some((t) => t.id === e) && fn(e),
          mn(false),
          vn((e) => e + 1),
          window.requestAnimationFrame(() =>
            Ee.current?.querySelector('[role="option"][tabindex="0"]')?.focus({
              preventScroll: true,
            }),
          ),
          true)
        : false,
    Sn = () => {
      Q &&
        (mn(true),
        v?.(Q.id),
        q("Later – the decision waits above the composer"),
        window.requestAnimationFrame(() =>
          P.current?.focus({
            preventScroll: true,
          }),
        ));
    },
    Cn = (e, t) =>
      t === "approve"
        ? A.approved
        : t === "decline"
          ? A.declined
          : t.option
            ? (e.options?.find((e) => e.id === t.option)?.title ?? t.option)
            : (t.text ?? ""),
    wn = (e, t, n) => {
      let r = Cn(e, t);
      (un((t) => t.filter((t) => t.id !== e.id)),
        fn(null),
        gn((t) => ({
          ...t,
          [e.id]: r,
        })));
      let i = {
        id: `a-${L()}`,
        role: "user",
        text: r,
        at: Date.now(),
        answer: {
          id: e.id,
          question: e.question,
        },
        status: X ? "sent" : "queued",
      };
      if (
        (H((e) => [...e, i]),
        Yt(),
        ee?.(e.id, t),
        q(`${A.answered}: ${r}`),
        e.taskId &&
          bn((t) =>
            t[e.taskId]
              ? {
                  ...t,
                  [e.taskId]: {
                    ...t[e.taskId],
                    decided: [
                      {
                        question: e.question,
                        answer: r,
                        at: Date.now(),
                      },
                      ...(t[e.taskId].decided ?? []),
                    ],
                  },
                }
              : t,
          ),
        n &&
          window.requestAnimationFrame(() =>
            P.current?.focus({
              preventScroll: true,
            }),
          ),
        j)
      )
        return;
      let a = he[e.id]?.(t, r) ?? {
          text: `Got it – ${r}. I'll take it from here.`,
        },
        o = `r-${L()}`,
        s = [
          {
            wait: 450,
          },
          {
            apply: (e) => [
              ...e,
              {
                id: o,
                role: "agent",
                at: Date.now(),
                streaming: true,
                parts: [],
              },
            ],
          },
          {
            wait: 350,
          },
          {
            stream: {
              id: o,
              text: a.text,
            },
          },
          ...(a.task && e.taskId
            ? [
                {
                  run: () => Tn(e.taskId, a.task),
                },
              ]
            : []),
          {
            apply: (e) =>
              z(e, o, (e) => ({
                ...e,
                streaming: false,
              })),
          },
        ];
      X ? Dt.current(s) : Mt.current.set(i.id, s);
    },
    Tn = (e, t) => {
      (H((n) =>
        n.map((n) =>
          n.role === "agent"
            ? {
                ...n,
                parts: n.parts.map((n) =>
                  n.kind === "task" && n.task.id === e
                    ? {
                        ...n,
                        task: {
                          ...n.task,
                          ...t,
                        },
                      }
                    : n,
                ),
              }
            : n,
        ),
      ),
        bn((n) => {
          let r = n[e];
          return !r?.steps || !t.steps
            ? n
            : {
                ...n,
                [e]: {
                  ...r,
                  steps: r.steps.map((e, n) =>
                    n < t.steps.done
                      ? {
                          ...e,
                          done: true,
                        }
                      : e,
                  ),
                  history: [t.status ?? "Moved on", ...(r.history ?? [])],
                },
              };
        }));
    },
    En = Math.max(0, h.needs - Object.keys(hn).length),
    Dn = (e) => (hn[e] === undefined ? (Z.some((t) => t.id === e) ? "waiting" : "inbox") : "answered"),
    On = (e) => {
      if (Dn(e) === "answered") {
        N.current?.querySelector(`[data-answer="${CSS.escape(e)}"]`)?.scrollIntoView({
          block: "center",
          behavior: je() ? "auto" : "smooth",
        });
        return;
      }
      xn(e) || Rn(e);
    },
    kn = W.filter((e) => e.kind !== "voice"),
    An = kn.some((e) => e.state === "uploading" || e.state === "paused"),
    jn = kn.some((e) => e.state === "failed"),
    Mn = kn.filter((e) => e.state === "done"),
    Nn = (e) => {
      if (T) return;
      if (An) return q(A.waitUploads);
      if (jn) return q(A.fixUploads);
      let t = (e ?? Be).trim();
      if (!t && !Mn.length) return;
      let n = Mn.map(({ id: e, name: t, size: n, kind: r, seconds: i }) => ({
          id: e,
          name: t,
          size: n,
          kind: r,
          seconds: i,
        })),
        r = {
          id: `m-${L()}`,
          role: "user",
          text: t,
          at: Date.now(),
          attachments: n.length ? n : undefined,
          status: X ? "sent" : "queued",
        };
      (H((e) => [...e, r]),
        U(""),
        G((e) => e.filter((e) => e.kind === "voice")),
        Yt(),
        X ? Nt(r) : q(`${A.waiting} – it goes out when you're back online`));
    };
  useEffect(() => {
    let e = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      let t = document.activeElement;
      (!t || t === document.body || _e.current?.contains(t)) &&
        (t?.closest(".ui-as-popover") ||
          Ae(t) ||
          (e.key === "/"
            ? (e.preventDefault(), (P.current ?? Oe.current?.querySelector("textarea"))?.focus())
            : e.key === "End" && (e.preventDefault(), Ot.current || Xt.current())));
    };
    return (window.addEventListener("keydown", e), () => window.removeEventListener("keydown", e));
  }, []);
  let [Pn, Fn] = useState(null),
    $ = Pn
      ? ((e) => {
          let t;
          for (let n of V)
            if (n.role === "agent") for (let r of n.parts) r.kind === "task" && r.task.id === e && (t = r.task);
          return t;
        })(Pn)
      : undefined,
    In = useWorkArea({
      tabs: [
        {
          id: "task",
          title: (!T && $?.title) || "Task",
          icon: CheckListIcon,
          content: T ? (
            <TaskPanelSkeleton />
          ) : $ ? (
            <TaskPanel
              task={$}
              detail={yn[$.id] ?? {}}
              waiting={Z.find((e) => e.taskId === $.id)}
              labels={A}
              onDecide={(e) => xn(e)}
              onOpenArtifact={(e) => In.open(e, $.title)}
              onShow={() => (ie ? ie($.id) : O?.("Tasks"))}
              key={$.id}
            />
          ) : null,
        },
        ...ae.map((e) => ({
          artifact: e,
        })),
      ],
      initialTabs: ae,
      defaultTabs: ["new"],
      loading: T,
      artifacts: x,
      newTab: {
        sources:
          ce ??
          (x === xe
            ? Ce
            : Object.keys(x)
                .slice(0, 3)
                .map((e) => Se(e, "Artifact"))),
      },
    }),
    Ln = (e) => {
      (Fn(e), In.show("task"), y?.(e));
    },
    Rn = (e) => (b ? b(e) : O?.("Inbox")),
    zn = !T && !Lt && zt > 120 && !(Zt !== undefined && !At && Vt === 0);
  return (
    <AppShell
      active="Thread"
      nav={pe(T ? 0 : En)}
      groups={me}
      workspace={e}
      workspaceMeta="Pro · Personal"
      sideCards={false}
      chatsLoading={T}
      workArea={In}
      panelTitle="Artifacts"
      defaultPanelOpen={false}
      panelWidth={{
        default: 420,
        min: 300,
        max: 640,
      }}
      onNavigate={O}
      {...k}
    >
      <div ref={_e} className="ui-th">
        <header className="ui-th-head">
          <h1 className="ui-th-sr" dir="auto">
            {A.title}
          </h1>
          {!T && (h.running > 0 || En > 0) && (
            <div className="ui-th-summary">
              <button
                type="button"
                className="ui-th-summary__item"
                aria-label={`${I(h.running, "task")} running – open Tasks`}
                onClick={() => O?.("Tasks")}
              >
                <span className="ui-th-summary__ring" aria-hidden="true" />
                <span className="ui-th-num">{F.format(h.running)}</span>
                {" running"}
              </button>
              {En > 0 && (
                <>
                  <span className="ui-th-summary__sep" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    className="ui-th-summary__item"
                    aria-label={`${I(En, "question")} waiting – ${Z.length ? "show the decision" : "open Inbox"}`}
                    onClick={() => xn() || Rn()}
                  >
                    <span className="ui-th-summary__dot" aria-hidden="true" />
                    <span className="ui-th-num">{F.format(En)}</span>
                    {" need"}
                    {En === 1 ? "s" : ""}
                    {" you"}
                  </button>
                </>
              )}
            </div>
          )}
        </header>
        <div className="ui-th-body">
          {!T && <ConnectionBanner connection={_t} back={ht} retryIn={pt} labels={A} onRetry={() => yt(true)} />}
          <div
            ref={M}
            className="ui-th-scroll"
            onScroll={qt}
            onWheel={Jt}
            onTouchMove={Jt}
            onPointerDown={Jt}
            onKeyDown={Jt}
          >
            <div
              ref={N}
              className="ui-th-col"
              role="log"
              aria-live="polite"
              aria-busy={At || T}
              aria-label={A.conversation}
            >
              {T ? (
                <ThreadSkeleton />
              ) : E ? (
                <div className="ui-th-empty">
                  <EmptyState
                    bare={true}
                    icon={BubbleChatAddIcon}
                    title={A.emptyTitle}
                    text={A.emptyText}
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Icon icon={PencilEdit02Icon} size={15} />}
                        onClick={() => O?.("New chat")}
                      >
                        {A.emptyAction}
                      </Button>
                    }
                  />
                </div>
              ) : (
                V.map((e, t) => (
                  <Fragment key={e.id}>
                    {t === $t && Zt !== undefined && (
                      <>
                        <AwayCard
                          cardRef={ve}
                          messages={V.slice(t)}
                          labels={A}
                          onTask={Ln}
                          onInbox={(e) => (e ? On(e) : Rn())}
                          onTasks={() => O?.("Tasks")}
                        />
                        <UnreadDivider since={Zt} labels={A} onRead={en} />
                      </>
                    )}
                    {e.role === "user" ? (
                      <UserMessage message={e} labels={A} onRetry={() => Ft(e.id)} />
                    ) : (
                      <AgentMessage
                        message={e}
                        first={V[t - 1]?.role !== "agent" || t === $t}
                        now={Je}
                        labels={A}
                        askState={Dn}
                        onTask={Ln}
                        onAsk={On}
                        onRetry={() => Ft(e.id)}
                      />
                    )}
                  </Fragment>
                ))
              )}
            </div>
          </div>
          {zn && <JumpButton lines={Vt} live={At} labels={A} onJump={Yt} />}
        </div>
        <div
          ref={Oe}
          className="ui-th-foot"
          data-loading={T || undefined}
          onKeyDownCapture={(e) => {
            T &&
              e.key === "Enter" &&
              !e.shiftKey &&
              e.target.matches("textarea") &&
              (e.preventDefault(), e.stopPropagation());
          }}
          onClickCapture={(e) => {
            T && e.target.closest(".ui-ccc__send") && (e.preventDefault(), e.stopPropagation());
          }}
          onKeyDown={(e) => {
            e.key === "Escape" &&
              e.target.matches("textarea") &&
              (K === null ? At && (e.preventDefault(), Pt()) : (e.preventDefault(), ln(false)));
          }}
        >
          <div className="ui-th-foot__col">
            <DecisionDock
              decision={T ? null : Q}
              folded={pn}
              count={T ? 0 : Z.length}
              index={Q ? Z.indexOf(Q) : 0}
              flash={_n}
              dockRef={Ee}
              labels={A}
              onPage={(e) => {
                if (!Q) return;
                let t = Z.indexOf(Q);
                fn(Z[(t + e + Z.length) % Z.length].id);
              }}
              onAnswer={(e, t) => Q && wn(Q, e, t)}
              onLater={Sn}
              onShow={() => xn()}
            />
            {(W.length > 0 || K !== null || At) && (
              <div className="ui-th-above">
                {W.length > 0 && (
                  <ul className="ui-th-uploads" aria-label="Attachments">
                    {W.map((e) => (
                      <UploadChip upload={e} labels={A} onRemove={() => on(e.id)} onRetry={() => sn(e.id)} key={e.id} />
                    ))}
                  </ul>
                )}
                {K !== null && (
                  <div className="ui-th-voice" role="group" aria-label="Dictating">
                    <button
                      type="button"
                      className="ui-th-icon"
                      aria-label={A.dictateDiscard}
                      title={A.dictateDiscard}
                      onClick={() => ln(false)}
                    >
                      <Icon icon={CancelIcon} size={16} />
                    </button>
                    <span className="ui-th-voice__dot" aria-hidden="true" />
                    <span className="ui-th-wave" aria-hidden="true">
                      {He.map((e, t) => (
                        <i
                          style={{
                            height: `${Math.round(3 + e * 15)}px`,
                          }}
                          key={t}
                        />
                      ))}
                    </span>
                    <span
                      className="ui-th-voice__time ui-th-num"
                      role="timer"
                      aria-label={`Recording, ${Math.floor((Date.now() - K) / 1e3)} seconds`}
                    >
                      {De((Date.now() - K) / 1e3)}
                    </span>
                    <button
                      type="button"
                      className="ui-th-icon ui-th-icon--card"
                      aria-label={A.dictateDone}
                      title={A.dictateDone}
                      onClick={() => ln(true)}
                    >
                      <Icon icon={Tick02Icon} size={16} stroke={2.2} />
                    </button>
                  </div>
                )}
                {At && K === null && (
                  <button type="button" className="ui-th-stop-pill" aria-keyshortcuts="Escape" onClick={Pt}>
                    <span className="ui-th-stop__square" aria-hidden="true" />
                    {A.stop}
                  </button>
                )}
              </div>
            )}
            <ChatComposer
              placeholder={A.placeholder}
              models={oe}
              tray={false}
              onSend={(e) => Nn(e)}
              onAttach={() => Ne.current?.click()}
            />
            <input
              ref={Ne}
              type="file"
              multiple={true}
              hidden={true}
              tabIndex={-1}
              onChange={(e) => (an(e.target.files), (e.target.value = ""))}
            />
          </div>
        </div>
        <p className="ui-th-sr" role="status" aria-live="polite">
          {Xe}
        </p>
      </div>
    </AppShell>
  );
}
function SkelLine({ w: e, h: t = 10, lh: n }) {
  return (
    <span
      className="ui-th-skel-line"
      style={
        n
          ? {
              height: n,
            }
          : undefined
      }
    >
      <Skeleton width={e} height={t} />
    </span>
  );
}
function SkelWho({ name: e }) {
  return (
    <span className="ui-th-who">
      <Skeleton width={16} height={16} radius={4} />
      <Skeleton width={e} height={10} />
      <Skeleton width={36} height={8} />
    </span>
  );
}
function SkelTools({ w: e }) {
  return (
    <div className="ui-th-tools" data-skel="">
      <span className="ui-th-tools__head">
        <span className="ui-th-tools__glyph">
          <Skeleton width={14} height={14} radius="50%" />
        </span>
        <Skeleton width={e} height={10} />
      </span>
    </div>
  );
}
function SkelTask({ title: e, status: t }) {
  return (
    <div className="ui-th-card ui-th-task" data-skel="">
      <Skeleton className="ui-th-ring" width={14} height={14} radius="50%" />
      <span className="ui-th-task__main">
        <SkelLine w={e} lh={20} />
        <SkelLine w={t} h={8} lh={16} />
      </span>
      <Skeleton className="ui-th-task__steps" width={22} height={8} />
      <span className="ui-th-skel-open">
        <Skeleton width={30} height={10} />
      </span>
    </div>
  );
}
function SkelText({ lines: e }) {
  return (
    <div className="ui-th-text" data-skel="">
      <p>
        {e.map((e, t) => (
          <SkelLine w={e} key={t} />
        ))}
      </p>
    </div>
  );
}
function SkelUser({ w: e }) {
  return (
    <div className="ui-th-user" data-skel="">
      <p className="ui-th-user__bubble">
        <SkelLine w={e} />
      </p>
    </div>
  );
}
function ThreadSkeleton() {
  return (
    <Loading label="Loading the conversation" className="ui-th-skel">
      <SkelUser w={248} />
      <div className="ui-th-agent" data-skel="">
        <SkelWho name={84} />
        <SkelTools w={112} />
        <SkelText lines={["100%", "94%", "52%"]} />
        <SkelTask title={168} status={120} />
        <SkelTask title={136} status={152} />
      </div>
      <SkelUser w={176} />
      <div className="ui-th-agent" data-skel="">
        <SkelWho name={84} />
        <SkelTools w={112} />
        <SkelText lines={["100%", "68%"]} />
      </div>
    </Loading>
  );
}
function TaskPanelSkeleton() {
  return (
    <Loading label="Loading the task" className="ui-th-tp">
      <p className="ui-th-tp__goal" data-skel="">
        <SkelLine w="100%" lh={20} />
        <SkelLine w="64%" lh={20} />
      </p>
      <dl className="ui-th-tp__props" data-skel="">
        {[112, 96, 72].map((e, t) => (
          <div key={t}>
            <dt>
              <Skeleton width={[40, 44, 48][t]} height={8} />
            </dt>
            <dd>
              <Skeleton width={e} height={10} />
            </dd>
          </div>
        ))}
      </dl>
      <section className="ui-th-tp__section" data-skel="">
        <span className="ui-th-tp__label">
          <SkelLine w={36} h={8} lh={16} />
        </span>
        <ol className="ui-th-tp__steps">
          {[152, 128, 176, 112].map((e, t) => (
            <li className="ui-th-tp__step" key={t}>
              <Skeleton width={15} height={15} radius="50%" />
              <Skeleton width={e} height={10} />
            </li>
          ))}
        </ol>
      </section>
    </Loading>
  );
}
function UserMessage({ message: e, labels: t, onRetry: n }) {
  return (
    <div className="ui-th-user" data-status={e.status ?? "sent"} data-answer={e.answer?.id}>
      <span className="ui-th-sr">{e.answer ? "You answered:" : "You said:"}</span>
      {e.answer && (
        <span className="ui-th-user__context" dir="auto" title={e.answer.question}>
          {t.answered}
          {": "}
          {e.answer.question}
        </span>
      )}
      {e.attachments && e.attachments.length > 0 && (
        <ul className="ui-th-user__files" aria-label="Attachments">
          {e.attachments.map((e) => (
            <li className="ui-th-file" key={e.id}>
              <FileMark attachment={e} />
              <span className="ui-th-file__text">
                <span className="ui-th-file__name" title={e.name}>
                  {e.name}
                </span>
                <span className="ui-th-file__meta ui-th-num">
                  {e.kind === "voice" && e.seconds ? De(e.seconds) : Oe(e.size)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {e.text && (
        <p className="ui-th-user__bubble" dir="auto">
          {e.text}
        </p>
      )}
      {e.status === "queued" && (
        <span className="ui-th-user__state">
          <Icon icon={Clock01Icon} size={12} />
          {t.waiting}
        </span>
      )}
      {e.status === "sending" && (
        <span className="ui-th-user__state">
          <Spinner size={12} />
          {t.sending}
        </span>
      )}
      {e.status === "failed" && (
        <span className="ui-th-user__state ui-th-user__state--error">
          <span className="ui-th-errmark" aria-hidden="true">
            <Icon icon={Alert02Icon} size={12} />
          </span>
          {t.failedSend}
          {" ·"}
          <button type="button" className="ui-th-link" onClick={n}>
            {t.retry}
          </button>
        </span>
      )}
    </div>
  );
}
function AgentMessage({ message: e, first: t, now: n, labels: r, askState: a, onTask: o, onAsk: s, onRetry: c }) {
  let l = useShellWorkArea(),
    u = e.parts.length - 1;
  return (
    <div className="ui-th-agent" data-streaming={e.streaming || undefined}>
      {t ? (
        <span className="ui-th-who">
          <span className="ui-th-avatar" data-busy={e.streaming || undefined} aria-hidden="true">
            {q.map((e, t) => (
              <i
                data-on={e || undefined}
                style={{
                  animationDelay: `${et[t]}ms`,
                }}
                key={t}
              />
            ))}
          </span>
          {r.orchestrator}
          <time className="ui-th-who__time ui-th-num" dateTime={new Date(e.at).toISOString()}>
            {Te.format(e.at)}
          </time>
        </span>
      ) : (
        <span className="ui-th-sr">{r.orchestrator}:</span>
      )}
      {e.parts.map((t, i) => {
        let d = `${t.kind}-${i}`;
        switch (t.kind) {
          case "text":
            return (
              <div className="ui-th-text" dir="auto" key={d}>
                {t.text.split(/\n{2,}/).map((t, n, r) => (
                  <p key={n}>
                    {t}
                    {e.streaming && i === u && n === r.length - 1 && (
                      <span className="ui-th-caret" aria-hidden="true" />
                    )}
                  </p>
                ))}
              </div>
            );
          case "tools":
            return <ToolSteps tools={t.tools} now={n} key={t.id} />;
          case "task":
            return <TaskCard task={t.task} labels={r} onOpen={() => o(t.task.id)} key={d} />;
          case "decision":
            return <AskChip ask={t.ask} state={a(t.ask.id)} labels={r} onClick={() => s(t.ask.id)} key={d} />;
          case "artifacts":
            return (
              <div className="ui-th-files" key={d}>
                <ArtifactChips names={t.names} onOpen={(e) => R(l, e, r.title)} />
              </div>
            );
          case "error":
            return <ErrorNote text={t.text} labels={r} onRetry={t.retry ? c : undefined} key={d} />;
        }
      })}
      {e.streaming && e.parts[u]?.kind !== "text" && e.parts[u]?.kind !== "tools" && (
        <span className="ui-th-caret ui-th-caret--alone" aria-hidden="true" />
      )}
      {e.stopped && (
        <span className="ui-th-stopped">
          <span className="ui-th-stopped__mark" aria-hidden="true" />
          {r.stopped}
        </span>
      )}
    </div>
  );
}
function ToolSteps({ tools: e, now: t }) {
  let n = e.filter((e) => e.status === "running").length,
    i = e.filter((e) => e.status === "failed").length,
    a = e.some((e) => e.status === "stopped"),
    o = n === 0,
    [s, c] = useState(null),
    [u, d] = useState(false),
    f = useRef(!o);
  useEffect(() => {
    if (!o) {
      f.current = true;
      return;
    }
    if (!f.current) return;
    ((f.current = false), d(true));
    let e = window.setTimeout(() => d(false), 650);
    return () => window.clearTimeout(e);
  }, [o]);
  let p = s ?? (!o || u || i > 0),
    h = Math.max(0, ...e.map((e) => e.ms ?? 0)),
    g = e.length,
    _ = o
      ? a
        ? `Stopped · ${e.filter((e) => e.status === "done").length} of ${g} ran`
        : `Ran ${I(g, "tool")}${i ? ` · ${i} failed` : ` · ${Ee(h)}`}`
      : g === 1
        ? "Running a tool"
        : `Running ${g} tools in parallel`,
    ee = `ui-th-tools-${useId().replace(/:/g, "")}`;
  return (
    <div className="ui-th-tools" data-open={p} data-state={o ? (i ? "failed" : "done") : "running"}>
      <button type="button" className="ui-th-tools__head" aria-expanded={p} aria-controls={ee} onClick={() => c(!p)}>
        <span className="ui-th-tools__glyph" aria-hidden="true">
          {o ? (
            i ? (
              <Icon icon={Alert02Icon} size={14} />
            ) : (
              <Icon icon={Tick02Icon} size={14} stroke={2.2} />
            )
          ) : (
            <Spinner />
          )}
        </span>
        <span className="ui-th-tools__title" data-shimmer={!o || undefined} data-text={_} key={o ? "done" : "run"}>
          {_}
        </span>
        <span className="ui-th-tools__chev" aria-hidden="true">
          <Icon icon={ArrowRight01Icon} size={12} />
        </span>
      </button>
      <div className="ui-th-tools__wrap" id={ee} inert={!p}>
        <ul className="ui-th-tools__list">
          {e.map((e) => (
            <li className="ui-th-tool" data-status={e.status} key={e.id}>
              <span className="ui-th-tool__mark" aria-hidden="true">
                {e.status === "running" ? (
                  <Spinner size={12} />
                ) : e.status === "failed" ? (
                  <Icon icon={Alert02Icon} size={12} />
                ) : e.status === "stopped" ? (
                  <span className="ui-th-tool__stop" />
                ) : (
                  <Icon icon={Tick02Icon} size={12} stroke={2.4} />
                )}
              </span>
              {e.icon && (
                <span className="ui-th-tool__icon" aria-hidden="true">
                  <Icon icon={e.icon} size={13} />
                </span>
              )}
              <span className="ui-th-tool__label" dir="auto" title={e.label}>
                {e.label}
                {e.error && (
                  <span className="ui-th-tool__error">
                    {" · "}
                    {e.error}
                  </span>
                )}
              </span>
              <span className="ui-th-tool__time ui-th-num">
                {e.status === "running" ? Ee(Math.max(0, t - (e.startedAt ?? t))) : e.ms === undefined ? "" : Ee(e.ms)}
              </span>
              <span className="ui-th-sr">
                {e.status === "running"
                  ? ", running"
                  : e.status === "failed"
                    ? ", failed"
                    : e.status === "stopped"
                      ? ", stopped"
                      : ", done"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
function TaskRing({ task: e }) {
  let t = e.steps,
    n = e.done ? 1 : t && t.total ? t.done / t.total : 0,
    r = 2 * Math.PI * 2;
  return (
    <svg
      className="ui-th-ring"
      viewBox="0 0 14 14"
      width="14"
      height="14"
      aria-hidden="true"
      style={{
        color: Ne(n, e.done),
      }}
    >
      <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {n > 0 && (
        <circle
          cx="7"
          cy="7"
          r={2}
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeDasharray={`${r * n} ${r}`}
          transform="rotate(-90 7 7)"
        />
      )}
    </svg>
  );
}
function TaskCard({ task: e, labels: t, onOpen: n }) {
  let r = e.steps;
  return (
    <div className="ui-th-card ui-th-task" data-done={e.done || undefined} onClick={n}>
      <TaskRing task={e} />
      <span className="ui-th-task__main">
        <span className="ui-th-task__title" dir="auto" title={e.title}>
          {e.title}
        </span>
        <span className="ui-th-task__status" dir="auto">
          {e.status}
        </span>
      </span>
      {r && (
        <span className="ui-th-task__steps ui-th-num" aria-label={`${r.done} of ${r.total} steps`}>
          {r.done}/{r.total}
        </span>
      )}
      <button
        type="button"
        className="ui-th-btn ui-th-btn--quiet"
        aria-label={`${t.open} ${e.title} in Tasks – ${e.status}${r ? `, ${r.done} of ${r.total} steps` : ""}`}
        onClick={(e) => {
          (e.stopPropagation(), n());
        }}
      >
        {t.open}
      </button>
    </div>
  );
}
function AskChip({ ask: e, state: t, labels: n, onClick: r }) {
  return (
    <button type="button" className="ui-th-ask" data-state={t} onClick={r}>
      <span className="ui-th-ask__dot" aria-hidden="true" />
      <span className="ui-th-ask__text" dir="auto">
        {n.asked}
        {": "}
        <span className="ui-th-ask__q">{e.question}</span>
      </span>
      <span className="ui-th-ask__state">
        {"· "}
        {t === "answered" ? n.answeredBelow : n.waitingOnYou}
      </span>
    </button>
  );
}
function ErrorNote({ text: e, labels: t, onRetry: n }) {
  return (
    <div className="ui-th-error">
      <span className="ui-th-errmark" aria-hidden="true">
        <Icon icon={Alert02Icon} size={14} />
      </span>
      <span className="ui-th-error__text" dir="auto">
        {e}
      </span>
      {n && (
        <button type="button" className="ui-th-btn ui-th-btn--quiet ui-th-error__retry" onClick={n}>
          <Icon icon={ue} size={13} />
          <span>{t.retry}</span>
        </button>
      )}
    </div>
  );
}
function AwayCard({ cardRef: e, messages: t, labels: n, onTask: r, onInbox: i, onTasks: a }) {
  let o = new Map(),
    s = new Map();
  for (let e of t)
    if (e.role === "agent")
      for (let t of e.parts)
        (t.kind === "task" && t.task.done && o.set(t.task.id, t.task), t.kind === "decision" && s.set(t.ask.id, t.ask));
  let c = [
      o.size ? `${F.format(o.size)} done` : "",
      s.size ? `${F.format(s.size)} need${s.size === 1 ? "s" : ""} you` : "",
    ].filter(Boolean),
    l = t.length;
  return (
    <section ref={e} className="ui-th-away" aria-label={`${n.away}: ${c.join(", ") || I(l, "new message")}`}>
      <header className="ui-th-away__head">
        <span className="ui-th-away__title">{n.away}</span>
        <span className="ui-th-away__counts ui-th-num">{c.length ? c.join(" · ") : I(l, "new message")}</span>
      </header>
      {(o.size > 0 || s.size > 0) && (
        <ul className="ui-th-away__list">
          {[...o.values()].map((e) => (
            <li key={e.id}>
              <button type="button" className="ui-th-away__row" onClick={() => r(e.id)}>
                <TaskRing task={e} />
                <span className="ui-th-away__name" dir="auto">
                  {e.title}
                </span>
                <span className="ui-th-away__note" dir="auto">
                  {e.status}
                </span>
              </button>
            </li>
          ))}
          {[...s.values()].map((e) => (
            <li key={e.id}>
              <button type="button" className="ui-th-away__row" onClick={() => i(e.id)}>
                <span className="ui-th-away__dot" aria-hidden="true" />
                <span className="ui-th-away__name" dir="auto">
                  {e.question}
                </span>
                <span className="ui-th-badge">{n.needsYou}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="ui-th-away__links">
        <button type="button" className="ui-th-link" onClick={a}>
          {n.openTasks}
          <Icon icon={ArrowRight01Icon} size={12} />
        </button>
        {s.size > 0 && (
          <button type="button" className="ui-th-link" onClick={() => i()}>
            {n.openInbox}
            <Icon icon={ArrowRight01Icon} size={12} />
          </button>
        )}
      </div>
    </section>
  );
}
function UnreadDivider({ since: e, labels: t, onRead: n }) {
  return (
    <div className="ui-th-divider">
      <span className="ui-th-divider__line" aria-hidden="true" />
      <span className="ui-th-divider__label">
        {"New since "}
        {Te.format(e)}
      </span>
      <span className="ui-th-divider__line" aria-hidden="true" />
      <button type="button" className="ui-th-link" onClick={n}>
        <Icon icon={Tick02Icon} size={12} />
        {t.markRead}
      </button>
    </div>
  );
}
let q = [true, false, true, false, true, false, true, false, true],
  et = [0, 90, 180, 90, 180, 270, 180, 270, 360];
function ConnectionBanner({ connection: e, back: t, retryIn: n, labels: r, onRetry: i }) {
  return (
    <div className="ui-th-banner-wrap" role="status" aria-live="polite">
      {(e !== "online" || t) && (
        <div className="ui-th-banner" data-state={e === "online" ? "back" : e}>
          {e === "online" ? (
            <span className="ui-th-banner__ok" aria-hidden="true">
              <Icon icon={Tick02Icon} size={14} stroke={2.2} />
            </span>
          ) : (
            <Spinner />
          )}
          <span className="ui-th-banner__text">
            {e === "online" ? r.backOnline : e === "reconnecting" ? r.reconnecting : r.offline}
          </span>
          {e === "offline" && (
            <>
              <span className="ui-th-banner__count ui-th-num" aria-hidden="true">
                {"Retrying in "}
                {Math.max(0, n)}s
              </span>
              <button type="button" className="ui-th-btn ui-th-btn--quiet ui-th-banner__retry" onClick={i}>
                {r.retryNow}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
function JumpButton({ lines: e, live: t, labels: n, onJump: r }) {
  let i = e > 0 ? I(e, "new line") : "";
  return (
    <button
      type="button"
      className="ui-th-jump"
      aria-label={[n.jump, i, t ? "still writing" : ""].filter(Boolean).join(", ")}
      aria-keyshortcuts="End"
      onClick={r}
    >
      {t && <span className="ui-th-jump__live" aria-hidden="true" />}
      <span>{n.jump}</span>
      {i && (
        <span className="ui-th-jump__count ui-th-num">
          {"· "}
          {i}
        </span>
      )}
      <Icon icon={ArrowDown02Icon} size={14} />
    </button>
  );
}
function FileMark({ attachment: e }) {
  return e.kind === "voice" ? (
    <span className="ui-th-file__mark" data-kind="voice" aria-hidden="true">
      <Icon icon={Mic01Icon} size={14} />
    </span>
  ) : e.kind === "video" ? (
    <span className="ui-th-file__mark" data-kind="video" aria-hidden="true">
      <Icon icon={fe} size={14} />
    </span>
  ) : (
    <span className="ui-th-file__mark" aria-hidden="true">
      {fileGlyph(e.name)}
    </span>
  );
}
function UploadRing({ value: e }) {
  let t = 2 * Math.PI * 5;
  return (
    <svg className="ui-th-upring" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
      <circle cx="7" cy="7" r={5} fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2" />
      <circle
        cx="7"
        cy="7"
        r={5}
        fill="none"
        stroke="var(--th-c-blue)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={`${t * Math.max(0.02, e)} ${t}`}
        transform="rotate(-90 7 7)"
      />
    </svg>
  );
}
function DecisionDock({
  decision: e,
  folded: t,
  count: n,
  index: r,
  flash: i,
  dockRef: a,
  labels: o,
  onPage: s,
  onAnswer: c,
  onLater: l,
  onShow: u,
}) {
  let d = useRef(e);
  e && (d.current = e);
  let f = e ?? d.current,
    p = e ? (t ? "min" : "full") : "none";
  return (
    <div className="ui-th-dockwrap" data-mode={p} inert={p === "none"}>
      <div className="ui-th-dockwrap__inner">
        {p === "min" ? (
          <div className="ui-th-dockmin">
            <span className="ui-th-dockmin__dot" aria-hidden="true" />
            <span className="ui-th-num">{n === 1 ? "1 decision waiting" : `${F.format(n)} decisions waiting`}</span>
            <button type="button" className="ui-th-link" onClick={u}>
              {o.show}
            </button>
          </div>
        ) : f ? (
          <DecisionCard
            decision={f}
            count={n}
            index={r}
            flash={i}
            dockRef={a}
            labels={o}
            onPage={s}
            onAnswer={c}
            onLater={l}
            key={f.id}
          />
        ) : null}
      </div>
    </div>
  );
}
function DecisionCard({
  decision: e,
  count: t,
  index: n,
  flash: r,
  dockRef: i,
  labels: a,
  onPage: o,
  onAnswer: c,
  onLater: l,
}) {
  let u = `ui-th-dock-q-${useId().replace(/:/g, "")}`,
    f =
      e.kind === "approval"
        ? [
            {
              id: "approve",
              title: a.approve,
              answer: "approve",
            },
            {
              id: "decline",
              title: a.decline,
              answer: "decline",
            },
          ]
        : (e.options ?? []).slice(0, 5).map((e) => ({
            ...e,
            answer: {
              option: e.id,
            },
          })),
    [p, h] = useState(() =>
      Math.max(
        0,
        f.findIndex((e) => e.recommended),
      ),
    ),
    g = e.kind === "pick",
    [_, ee] = useState(""),
    y = useRef(null),
    ne = () => {
      let e = _.trim();
      if (!e) return y.current?.focus();
      c(
        {
          text: e,
        },
        true,
      );
    },
    [re, ie] = useState(false),
    b = useRef(r);
  useEffect(() => {
    if (r === b.current) return;
    ie(true);
    let e = window.setTimeout(() => ie(false), 700);
    return () => window.clearTimeout(e);
  }, [r]);
  let x = (e) => {
    (h(e), i.current?.querySelector(`[data-row="${e}"]`)?.focus());
  };
  return (
    <div
      ref={i}
      className="ui-th-dock"
      role="group"
      aria-labelledby={u}
      data-pulse={re || undefined}
      onKeyDown={(e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === "Escape") return (e.preventDefault(), l());
        if (e.target.getAttribute("role") !== "option") return;
        let t = Number(e.key);
        if (t >= 1 && t <= f.length) return (e.preventDefault(), c(f[t - 1].answer, true));
        if (t === f.length + 1 || (e.key === "ArrowDown" && p === f.length - 1))
          return (e.preventDefault(), y.current?.focus());
        let n = g ? ["ArrowRight", "ArrowDown"] : ["ArrowDown"],
          r = g ? ["ArrowLeft", "ArrowUp"] : ["ArrowUp"];
        n.includes(e.key)
          ? (e.preventDefault(), x(Math.min(f.length - 1, p + 1)))
          : r.includes(e.key)
            ? (e.preventDefault(), x(Math.max(0, p - 1)))
            : e.key === "Home"
              ? (e.preventDefault(), x(0))
              : e.key === "End"
                ? (e.preventDefault(), e.stopPropagation(), x(f.length - 1))
                : (e.key === "Enter" || e.key === " ") && (e.preventDefault(), c(f[p].answer, true));
      }}
    >
      <div className="ui-th-dock__head">
        <span className="ui-th-badge">{a.needsYou}</span>
        <span className="ui-th-dock__task" dir="auto">
          {e.task}
        </span>
        <span className="ui-th-dock__tools">
          {t > 1 && (
            <span className="ui-th-dock__pager">
              <button type="button" className="ui-th-dock__page" aria-label="Previous decision" onClick={() => o(-1)}>
                <Icon icon={ArrowLeft01Icon} size={12} />
              </button>
              <span className="ui-th-num" aria-live="polite">
                {n + 1}
                {" of "}
                {t}
              </span>
              <button type="button" className="ui-th-dock__page" aria-label="Next decision" onClick={() => o(1)}>
                <Icon icon={ArrowRight01Icon} size={12} />
              </button>
            </span>
          )}
          <button type="button" className="ui-th-link" aria-keyshortcuts="Escape" onClick={l}>
            {a.later}
          </button>
        </span>
      </div>
      <p id={u} className="ui-th-dock__q" dir="auto">
        {e.question}
      </p>
      {e.facts && e.facts.length > 0 && (
        <dl className="ui-th-dock__facts">
          {e.facts.slice(0, 3).map((e) => (
            <div key={e.label}>
              <dt>{e.label}</dt>
              <dd dir="auto">{e.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div
        className={g ? "ui-th-dock__tiles" : "ui-th-dock__rows"}
        role="listbox"
        aria-labelledby={u}
        aria-orientation={g ? "horizontal" : "vertical"}
      >
        {f.map((e, t) => (
          <button
            type="button"
            role="option"
            className={g ? "ui-th-tile" : "ui-th-opt"}
            data-row={t}
            aria-selected={t === p}
            aria-keyshortcuts={String(t + 1)}
            tabIndex={t === p ? 0 : -1}
            onFocus={() => h(t)}
            onClick={(t) => c(e.answer, t.detail === 0)}
            key={e.id}
          >
            {g && e.wireframe && (
              <span className="ui-th-tile__frame" aria-hidden="true">
                <Wireframe blocks={e.wireframe} />
              </span>
            )}
            <span className="ui-th-opt__row">
              <span className="ui-th-opt__num ui-th-num" aria-hidden="true">
                {t + 1}
              </span>
              <span className="ui-th-opt__text">
                <span className="ui-th-opt__title" dir="auto">
                  {e.title}
                </span>
                {!g && e.summary && (
                  <span className="ui-th-opt__summary" dir="auto">
                    {e.summary}
                  </span>
                )}
              </span>
              {e.recommended && <span className="ui-th-tag">{a.recommended}</span>}
            </span>
          </button>
        ))}
      </div>
      <div className="ui-th-own" onClick={(e) => e.target === e.currentTarget && y.current?.focus()}>
        <span className="ui-th-opt__num ui-th-num" aria-hidden="true">
          {f.length + 1}
        </span>
        <input
          ref={y}
          className="ui-th-own__input"
          value={_}
          placeholder={a.answerOwn}
          aria-label={`Your own answer: ${e.question}`}
          aria-keyshortcuts={String(f.length + 1)}
          dir="auto"
          onChange={(e) => ee(e.target.value)}
          onKeyDown={(e) => {
            e.nativeEvent.isComposing ||
              (e.key === "Enter"
                ? (e.preventDefault(), ne())
                : e.key === "ArrowUp" && !_ && (e.preventDefault(), x(f.length - 1)));
          }}
        />
        <button
          type="button"
          className="ui-th-send ui-th-own__send"
          aria-label={a.send}
          title={a.send}
          aria-disabled={!_.trim() || undefined}
          data-shown={_.trim() ? "" : undefined}
          onClick={ne}
        >
          <Icon icon={ArrowUp02Icon} size={14} stroke={2} />
        </button>
      </div>
    </div>
  );
}
function TaskPanel({ task: e, detail: t, waiting: n, labels: i, onDecide: a, onOpenArtifact: o, onShow: s }) {
  let c = t.steps ?? [],
    l = c.findIndex((e) => !e.done),
    u = (t.history ?? []).slice(0, 4),
    d = t.artifacts ?? [],
    f = [...(t.decided ?? [])].sort((e, t) => t.at - e.at).slice(0, 3);
  return (
    <div className="ui-th-tp" aria-label={`Task: ${e.title}`}>
      {t.goal && (
        <p className="ui-th-tp__goal" dir="auto">
          {t.goal}
        </p>
      )}
      {n && (
        <div className="ui-th-tp__needs">
          <span className="ui-th-tp__needs-text">
            <span className="ui-th-badge">{i.needsYou}</span>
            <span className="ui-th-tp__needs-q" dir="auto">
              {n.question}
            </span>
          </span>
          <button
            type="button"
            className="ui-th-btn ui-th-btn--dark"
            aria-label={`${i.decide}: ${n.question}`}
            onClick={() => a(n.id)}
          >
            {i.decide}
          </button>
        </div>
      )}
      <dl className="ui-th-tp__props">
        <div>
          <dt>Status</dt>
          <dd>
            <TaskRing task={e} />
            <span>{e.status}</span>
            {e.steps && (
              <span className="ui-th-num ui-th-tp__faint">
                {e.steps.done}/{e.steps.total}
              </span>
            )}
          </dd>
        </div>
        {t.project && (
          <div>
            <dt>Project</dt>
            <dd>
              <span dir="auto">{t.project}</span>
            </dd>
          </div>
        )}
        {t.started && (
          <div>
            <dt>Started</dt>
            <dd>
              <span>{t.started}</span>
            </dd>
          </div>
        )}
      </dl>
      {c.length > 0 && (
        <section className="ui-th-tp__section" aria-label={i.steps}>
          <h3 className="ui-th-tp__label">{i.steps}</h3>
          <ol className="ui-th-tp__steps">
            {c.map((e, t) => {
              let a = e.done ? "done" : t === l ? (n ? "you" : "now") : "later";
              return (
                <li className="ui-th-tp__step" data-state={a} key={e.label}>
                  <span className="ui-th-tp__mark" aria-hidden="true">
                    {e.done && <Icon icon={Tick02Icon} size={10} stroke={2.6} />}
                  </span>
                  <span className="ui-th-tp__step-label" dir="auto">
                    {e.label}
                  </span>
                  {a === "you" && (
                    <span className="ui-th-badge ui-th-tp__note" role="img" aria-label={i.needsYou} title={i.needsYou}>
                      <Icon icon={Alert02Icon} size={12} stroke={2} />
                    </span>
                  )}
                  <span className="ui-th-sr">
                    {a === "done" ? ", done" : a === "you" ? ", waiting on you" : a === "now" ? ", in progress" : ""}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {u.length > 0 && (
        <section className="ui-th-tp__section" aria-label={i.happened}>
          <h3 className="ui-th-tp__label">{i.happened}</h3>
          <ul className="ui-th-tp__history">
            {u.map((e, t) => (
              <li dir="auto" key={`${t}-${e}`}>
                {e}
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.length > 0 && (
        <section className="ui-th-tp__section" aria-label={i.artifacts}>
          <h3 className="ui-th-tp__label">
            {i.artifacts} <span className="ui-th-num ui-th-tp__faint">{d.length}</span>
          </h3>
          <ArtifactChips names={d} onOpen={o} />
        </section>
      )}
      {f.length > 0 && (
        <section className="ui-th-tp__section" aria-label={i.decided}>
          <h3 className="ui-th-tp__label">{i.decided}</h3>
          <ul className="ui-th-tp__decided">
            {f.map((e) => (
              <li key={e.question + e.at}>
                <Icon icon={Tick02Icon} size={14} />
                <span className="ui-th-tp__decided-text">
                  <span className="ui-th-tp__decided-q" dir="auto">
                    {e.question}
                  </span>
                  <span className="ui-th-tp__decided-a" dir="auto">
                    {e.answer}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="ui-th-tp__links">
        <button type="button" className="ui-th-tp__link" onClick={s}>
          <span>{i.showInTasks}</span>
          <Icon icon={ArrowRight01Icon} size={12} />
        </button>
      </div>
    </div>
  );
}
function UploadChip({ upload: e, labels: t, onRemove: n, onRetry: i }) {
  let a;
  switch (e.state) {
    case "uploading":
      a = (
        <>
          <UploadRing value={e.progress} />
          {Math.round(e.progress * 100)}
          {"% · "}
          {Oe(e.size)}
        </>
      );
      break;
    case "paused":
      a = (
        <>
          <UploadRing value={e.progress} />
          {t.pausedOffline}
        </>
      );
      break;
    case "failed":
      a = (
        <>
          <span className="ui-th-errmark" aria-hidden="true">
            <Icon icon={Alert02Icon} size={11} />
          </span>
          {t.uploadFailed}
          {" ·"}
          <button type="button" className="ui-th-link ui-th-link--tight" onClick={i}>
            {t.retry}
          </button>
        </>
      );
      break;
    case "waiting":
      a = t.savedOffline;
      break;
    case "transcribing":
      a = (
        <>
          <Spinner size={11} />
          {t.transcribing}
        </>
      );
      break;
    default:
      a = e.kind === "voice" && e.seconds ? De(e.seconds) : Oe(e.size);
  }
  let o = e.kind === "voice" && e.seconds ? `${e.name} · ${De(e.seconds)}` : e.name;
  return (
    <li className="ui-th-file ui-th-file--up" data-state={e.state}>
      <FileMark attachment={e} />
      <span className="ui-th-file__text">
        <span className="ui-th-file__name ui-th-num" title={o}>
          {o}
        </span>
        <span className="ui-th-file__meta ui-th-num" role={e.state === "failed" ? "alert" : undefined}>
          {a}
        </span>
      </span>
      <button
        type="button"
        className="ui-th-file__x"
        aria-label={`${e.state === "uploading" || e.state === "paused" ? "Cancel upload of" : "Remove"} ${o}`}
        title={e.state === "uploading" ? "Cancel" : "Remove"}
        onClick={n}
      >
        <Icon icon={CancelIcon} size={12} />
      </button>
      {e.state === "uploading" && (
        <span className="ui-th-file__bar" aria-hidden="true">
          <span
            style={{
              transform: `scaleX(${e.progress})`,
            }}
          />
        </span>
      )}
    </li>
  );
}

export { AgentThread };
