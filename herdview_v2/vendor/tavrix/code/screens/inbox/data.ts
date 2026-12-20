/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
/* Sample data of upstream's Agent Inbox preview: the items, the tasks behind them and the artifacts they open. */
import type { ReactNode } from "react";
import type { ShellArtifact, ShellFile, WireBlock } from "../app-shell";

/** A gray block on the 120 × 80 wireframe grid (r: corner radius) */
export type InboxWireBlock = WireBlock;

export type InboxOption = {
  id: string;
  title: string;
  summary?: string;
  /** Shows the Recommended badge and is picked by default */
  recommended?: boolean;
  pros?: string[];
  cons?: string[];
  /** A pick item's thumbnail: wireframe blocks, or your own preview */
  wireframe?: InboxWireBlock[];
  preview?: ReactNode;
};

/** What you answered: approve / decline, or an option and / or your own words */
export type InboxAnswer = "approve" | "decline" | { option?: string; text?: string };

export type InboxItem = {
  id: string;
  /** decision: options with pros and cons · pick: thumbnails · approval: facts to approve · question: free text */
  kind: "decision" | "pick" | "approval" | "question";
  question: string;
  context?: string;
  /** The task it belongs to – a key of `tasks` */
  task: string;
  /** When it came in (ms) */
  at: number;
  unread?: boolean;
  options?: InboxOption[];
  facts?: { label: string; value: string }[];
  suggestions?: string[];
  /** Set once answered */
  done?: { answer: InboxAnswer; at: number; label?: string; outcome?: string[]; artifacts?: string[] };
};

export type InboxTask = {
  goal?: string;
  project?: string;
  status?: "running" | "paused" | "done";
  started?: string;
  steps?: { label: string; done?: boolean }[];
  artifacts?: string[];
};

/** A file the work area opens – the shell's artifact; images are wireframe blocks and folder files carry bytes / times */
export type InboxArtifact = ShellArtifact;
export type InboxFile = ShellFile;

/** A time `minutes` before the page loaded */
const ago = (minutes: number) => Date.now() - minutes * 6e4;

export const wireframes: Record<"illustration" | "checklist" | "sample" | "bars" | "line", InboxWireBlock[]> = {
  illustration: [
    { x: 48, y: 16, w: 24, h: 20, r: 5, tone: "mid" },
    { x: 34, y: 44, w: 52, h: 4, tone: "mid" },
    { x: 42, y: 52, w: 36, h: 3, tone: "soft" },
    { x: 50, y: 61, w: 20, h: 7, r: 3, tone: "ink" },
  ],
  checklist: [
    { x: 12, y: 12, w: 44, h: 5, tone: "mid" },
    { x: 12, y: 22, w: 96, h: 3, r: 1.5, tone: "soft" },
    { x: 12, y: 22, w: 32, h: 3, r: 1.5, tone: "ink" },
    { x: 12, y: 34, w: 8, h: 8, r: 4, tone: "ink" },
    { x: 26, y: 36, w: 54, h: 4, tone: "mid" },
    { x: 12, y: 48, w: 8, h: 8, r: 4, tone: "soft" },
    { x: 26, y: 50, w: 46, h: 4, tone: "soft" },
    { x: 12, y: 62, w: 8, h: 8, r: 4, tone: "soft" },
    { x: 26, y: 64, w: 38, h: 4, tone: "soft" },
  ],
  sample: [
    { x: 14, y: 46, w: 10, h: 22, tone: "soft" },
    { x: 30, y: 36, w: 10, h: 32, tone: "soft" },
    { x: 46, y: 50, w: 10, h: 18, tone: "soft" },
    { x: 62, y: 28, w: 10, h: 40, tone: "soft" },
    { x: 78, y: 40, w: 10, h: 28, tone: "soft" },
    { x: 94, y: 22, w: 10, h: 46, tone: "soft" },
    { x: 34, y: 12, w: 52, h: 12, r: 6, tone: "ink" },
  ],
  bars: [
    { x: 14, y: 40, w: 12, h: 28, tone: "mid" },
    { x: 34, y: 28, w: 12, h: 40, tone: "mid" },
    { x: 54, y: 46, w: 12, h: 22, tone: "mid" },
    { x: 74, y: 20, w: 12, h: 48, tone: "ink" },
    { x: 94, y: 34, w: 12, h: 34, tone: "mid" },
  ],
  line: [
    { x: 12, y: 54, w: 24, h: 3, tone: "mid" },
    { x: 34, y: 44, w: 26, h: 3, tone: "mid" },
    { x: 58, y: 48, w: 24, h: 3, tone: "mid" },
    { x: 80, y: 26, w: 28, h: 3, tone: "ink" },
  ],
};

export const sampleItems: InboxItem[] = [
  {
    id: "queue",
    kind: "decision",
    question: "Which queue should the ingest service use?",
    context:
      "Events arrive in bursts of up to 20k a minute. The service needs retries, and a way to replay a day of events after a bad deploy.",
    task: "Ingest pipeline",
    at: ago(4),
    unread: true,
    options: [
      {
        id: "kafka",
        title: "Kafka",
        summary: "A durable log – replay is built in",
        recommended: true,
        pros: ["Replays any day after a bad deploy", "Takes the bursts with room to spare"],
        cons: ["One more cluster to run", "Overkill below a thousand events a minute"],
      },
      {
        id: "sqs",
        title: "SQS",
        summary: "Managed, nothing to operate",
        pros: ["No servers, pay per message", "Retries and dead letters built in"],
        cons: ["No replay – a message is gone once read", "Ordering only in FIFO queues"],
      },
      {
        id: "pg",
        title: "Postgres queue",
        summary: "Use the database you already have",
        pros: ["Nothing new to deploy", "Jobs and data in one transaction"],
        cons: ["Won't keep up with the bursts", "Replay means writing it yourself"],
      },
    ],
  },
  {
    id: "empty-state",
    kind: "pick",
    question: "Which empty state for the dashboard?",
    context: "New accounts land on an empty dashboard until their first sync finishes, about ten minutes.",
    task: "Client dashboard",
    at: ago(18),
    unread: true,
    options: [
      { id: "illustration", title: "Illustration", wireframe: wireframes.illustration },
      { id: "checklist", title: "Setup checklist", wireframe: wireframes.checklist },
      { id: "sample", title: "Sample data", wireframe: wireframes.sample },
    ],
  },
  {
    id: "weekly",
    kind: "approval",
    question: "Send the weekly update to Northwind?",
    context: "Drafted from this week's merged work and the two open questions. It goes out from your address.",
    task: "Weekly update",
    at: ago(42),
    unread: true,
    facts: [
      { label: "To", value: "Dana Reyes, Northwind" },
      { label: "Subject", value: "Week 45: ingest is live, dashboard in review" },
      { label: "Body", value: "Ingest runs on staging and took Tuesday's spike without losing an event…" },
    ],
  },
  {
    id: "tone",
    kind: "question",
    question: "What tone should the launch post have?",
    context: "The post announces the client portal on Thursday. The draft is ready apart from its voice.",
    task: "Launch post",
    at: ago(64),
    suggestions: ["Calm and factual", "Warm, a little playful", "Short, for developers"],
  },
  {
    id: "api-v1",
    kind: "decision",
    question: "Keep the old API until March or drop it now?",
    context: "Two clients still call v1, about 4% of traffic. Keeping it means every fix lands twice.",
    task: "API migration",
    at: ago(190),
    options: [
      {
        id: "keep",
        title: "Keep it until March",
        summary: "Clients move at their own pace",
        pros: ["No rushed migrations for the two clients", "Time to ship a migration guide"],
        cons: ["Every fix lands in two versions", "Three more months of v1 tests"],
      },
      {
        id: "drop",
        title: "Drop it now",
        summary: "One codebase from next week",
        pros: ["Half the surface to maintain", "The new auth applies everywhere"],
        cons: ["Two clients have to move this week"],
      },
    ],
  },
  {
    id: "summaries",
    kind: "decision",
    question: "Which model should summarise support tickets?",
    task: "Support triage",
    at: ago(1560),
    options: [
      {
        id: "small",
        title: "The small model",
        summary: "With a weekly eval",
        pros: ["A tenth of the cost per ticket", "Fast enough to run on every ticket"],
      },
      { id: "large", title: "The large model", summary: "Better on long threads" },
    ],
    done: {
      answer: { option: "small" },
      at: ago(1500),
      outcome: ["Runs on 2 of 5 support queues", "First weekly eval: 94% match a human summary"],
      artifacts: ["triage-eval.csv"],
    },
  },
  {
    id: "auth-merge",
    kind: "approval",
    question: "Merge the auth refactor before the demo?",
    task: "Auth refactor",
    at: ago(1800),
    facts: [
      { label: "Branch", value: "auth-refactor → main" },
      { label: "Change", value: "41 files, all checks green" },
    ],
    done: {
      answer: "approve",
      at: ago(1740),
      outcome: ["Merged into main", "Deployed to staging before the demo"],
      artifacts: ["auth-refactor.md"],
    },
  },
  {
    id: "usage-chart",
    kind: "pick",
    question: "Which chart for the usage page?",
    task: "Client dashboard",
    at: ago(3000),
    options: [
      { id: "bars", title: "Bars", summary: "One bar per day, easy to compare", wireframe: wireframes.bars },
      { id: "line", title: "Line", wireframe: wireframes.line },
    ],
    done: {
      answer: { option: "bars" },
      at: ago(2940),
      outcome: ["Usage page shipped with daily bars", "Northwind's team opened it 31 times this week"],
      artifacts: ["usage-page.png", "screens"],
    },
  },
];

export const sampleTasks: Record<string, InboxTask> = {
  "Ingest pipeline": {
    goal: "Take in Northwind's order events and keep a day of them to replay after a bad deploy.",
    project: "Northwind",
    status: "running",
    started: "Mon, Nov 3",
    steps: [
      { label: "Draft the event schema", done: true },
      { label: "Load test at 20k a minute", done: true },
      { label: "Pick a queue" },
      { label: "Deploy to staging" },
    ],
    artifacts: ["ingest-design.md", "load-test-results.csv", "event-schema.json", "staging"],
  },
  "Client dashboard": {
    goal: "A usage dashboard Northwind's team opens every morning.",
    project: "Northwind",
    status: "running",
    started: "Tue, Oct 28",
    steps: [{ label: "Usage page", done: true }, { label: "Empty state" }, { label: "Alerts page" }],
    artifacts: ["dashboard-spec.md", "usage-sample.csv", "screens"],
  },
  "Weekly update": {
    goal: "Tell Northwind what shipped this week and what needs their answer.",
    project: "Northwind",
    status: "running",
    started: "Today",
    steps: [{ label: "Collect merged work", done: true }, { label: "Draft the email", done: true }, { label: "Send it" }],
    artifacts: ["weekly-update-week-45.md"],
  },
  "Launch post": {
    goal: "Announce the open-source release of the eval kit.",
    project: "Evalkit",
    status: "running",
    started: "Wed, Nov 5",
    steps: [
      { label: "Outline", done: true },
      { label: "Pick the tone" },
      { label: "First draft" },
      { label: "Schedule" },
    ],
    artifacts: ["launch-outline.md", "benchmarks.csv"],
  },
  "API migration": {
    goal: "Move every client from the v1 API to v2 without breaking a running integration.",
    project: "Platform",
    status: "running",
    started: "Mon, Oct 20",
    steps: [
      { label: "Ship v2", done: true },
      { label: "Move our own apps", done: true },
      { label: "Decide on the v1 end date" },
      { label: "Write to the clients" },
    ],
    artifacts: ["migration-plan.md", "v1-traffic.csv"],
  },
  "Support triage": {
    goal: "Sort and summarise incoming support tickets before anyone reads them.",
    project: "Platform",
    status: "running",
    started: "Thu, Oct 30",
    steps: [
      { label: "Pick a model", done: true },
      { label: "Weekly eval", done: true },
      { label: "Roll out to all queues" },
    ],
    artifacts: ["triage-eval.csv", "prompts"],
  },
  "Auth refactor": {
    goal: "One sign-in flow for web and mobile before the demo.",
    project: "Platform",
    status: "done",
    started: "Fri, Oct 24",
    steps: [
      { label: "Refactor", done: true },
      { label: "Merge", done: true },
    ],
    artifacts: ["auth-refactor.md"],
  },
};

/** Artifacts open next to the Task tab at the start */
export const sampleOpenArtifacts: { task: string; name: string }[] = [
  { task: "Ingest pipeline", name: "ingest-design.md" },
  { task: "Ingest pipeline", name: "load-test-results.csv" },
];

export const sampleArtifacts: Record<string, InboxArtifact> = {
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
      ["Events / min", "p50", "p95", "p99", "Errors", "Retries", "CPU", "Memory"],
      ["5,000", "21 ms", "38 ms", "61 ms", "0", "0", "18%", "1.1 GB"],
      ["10,000", "27 ms", "52 ms", "88 ms", "0", "3", "31%", "1.4 GB"],
      ["20,000", "41 ms", "96 ms", "180 ms", "0.02%", "41", "58%", "2.0 GB"],
      ["30,000", "160 ms", "410 ms", "1,240 ms", "1.8%", "1,912", "94%", "3.6 GB"],
    ],
  },
  "event-schema.json": {
    updated: "Updated Mon",
    code: `{
  "id": "evt_…",
  "type": "order.created",
  "shop": "northwind-eu",
  "at": "2026-11-06T09:41:00Z",
  "total": { "amount": 129.0, "currency": "EUR" }
}`,
  },
  staging: {
    updated: "8 items",
    files: [
      {
        name: "fixtures",
        modified: ago(1620),
        files: [
          { name: "orders-sample.csv", size: 2140, modified: ago(1620) },
          { name: "refund-event.json", size: 412, modified: ago(1800) },
        ],
      },
      { name: "deploy.yaml", size: 1284, modified: ago(64) },
      { name: "docker-compose.yaml", size: 906, modified: ago(180) },
      { name: "smoke-test.md", size: 2918, modified: ago(71) },
      { name: "rollout-plan.md", size: 4120, modified: ago(3000) },
      { name: "canary-metrics.csv", size: 8960, modified: ago(120) },
      { name: "secrets.example.env", size: 356, modified: ago(1560) },
      { name: "architecture.png", size: 184300, modified: ago(5880) },
    ],
  },
  "deploy.yaml": {
    updated: "Updated 1h ago",
    code: `service: ingest
image: northwind/ingest:1.8.2
replicas: 3
resources:
  cpu: "1"
  memory: 2Gi
queue:
  kind: kafka
  topic: orders.v1
  partitions: 12
rollout:
  strategy: canary
  steps: [10, 50, 100]
  pause: 10m`,
  },
  "docker-compose.yaml": {
    updated: "Updated 3h ago",
    code: `services:
  ingest:
    build: .
    env_file: secrets.env
    ports: ["8080:8080"]
    depends_on: [kafka]
  kafka:
    image: bitnami/kafka:3.7
    ports: ["9092:9092"]`,
  },
  "smoke-test.md": {
    updated: "Updated 1h ago",
    doc: {
      title: "Smoke test – staging",
      paragraphs: [
        "Run after every deploy to staging, before the canary takes real traffic. Takes about four minutes.",
      ],
      bullets: [
        "[x] Health check answers 200",
        "[x] One order event goes through end to end",
        "[ ] A malformed event lands in the dead letter",
        "[ ] Replay of the last hour works",
      ],
    },
  },
  "rollout-plan.md": {
    updated: "Updated 2 days ago",
    doc: {
      title: "Rollout plan",
      paragraphs: [
        "Staging first, then 10% of production for an hour, then half, then everything. Each step waits for the error rate to stay under 0.1%.",
      ],
      bullets: ["Owner on call: Priya", "Roll back with one command", "Tell Northwind before the 50% step"],
    },
  },
  "canary-metrics.csv": {
    updated: "Updated 2h ago",
    table: [
      ["Step", "Traffic", "p95", "Errors", "Events / min"],
      ["1", "10%", "44 ms", "0.01%", "2,100"],
      ["2", "50%", "61 ms", "0.03%", "10,400"],
      ["3", "100%", "92 ms", "0.04%", "20,800"],
      ["Total", "", "=AVERAGE(C2:C4)", "=MAX(D2:D4)", "=SUM(E2:E4)"],
    ],
  },
  "secrets.example.env": {
    updated: "Updated yesterday",
    code: `# Copy to secrets.env – never commit the real one
KAFKA_BROKERS=localhost:9092
KAFKA_USER=ingest
KAFKA_PASSWORD=change-me
NORTHWIND_API_KEY=nw_test_xxxxxxxx
DEAD_LETTER_TOPIC=orders.dlq`,
  },
  "architecture.png": { updated: "4 days ago", image: wireframes.line },
  "orders-sample.csv": {
    updated: "Updated yesterday",
    table: [
      ["Order", "Shop", "Total", "Currency"],
      ["ord_1042", "northwind-eu", "129.00", "EUR"],
      ["ord_1043", "northwind-us", "54.90", "USD"],
      ["ord_1044", "northwind-eu", "312.40", "EUR"],
    ],
  },
  "refund-event.json": {
    updated: "Updated yesterday",
    code: `{
  "id": "evt_8f2a",
  "type": "order.refunded",
  "shop": "northwind-eu",
  "order": "ord_1042",
  "amount": { "value": 129.0, "currency": "EUR" }
}`,
  },
  "dashboard-spec.md": {
    updated: "Updated Oct 30",
    doc: {
      title: "Client dashboard",
      paragraphs: [
        "One page Northwind's team opens every morning: yesterday's usage, what changed, and anything that needs a look.",
      ],
      bullets: ["Usage by day", "An empty state for new accounts", "Alerts in one list"],
    },
  },
  "usage-page.png": { updated: "2 days ago", image: wireframes.bars },
  "triage-eval.csv": {
    updated: "Updated yesterday",
    table: [
      ["Queue", "Tickets", "Match"],
      ["Billing", "412", "96%"],
      ["Accounts", "288", "93%"],
      ["Bugs", "175", "91%"],
    ],
  },
  "weekly-update-week-45.md": {
    updated: "Drafted 42m ago",
    doc: {
      title: "Week 45",
      paragraphs: ["Hi Dana – ingest is live on staging and took the load test at 20k events a minute."],
      bullets: ["Dashboard: usage page shipped", "Needs your answer: the v1 end date"],
    },
  },
};
