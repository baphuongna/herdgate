"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import AgentFleet, { type FleetAgent, type FleetResolve, type FleetStatus } from "./index";
import { ClaudeMark, FigmaIcon, GithubIcon, GeminiMark, HubspotIcon, NotionIcon, OpenAIMark, SlackIcon, StripeIcon } from "./icons";

type DemoAgent = Omit<FleetAgent, "children"> & { from: number; to?: number; rate?: number; children?: DemoAgent[] };

const step = (title: string, tool?: ReactNode, took?: number, status?: FleetStatus) => ({
  title,
  tool,
  took: took === undefined ? undefined : took * 1000,
  status,
});

const base: DemoAgent[] = [
  {
    id: "launch",
    name: "Launch lead",
    model: "Opus 5.5",
    avatar: <ClaudeMark />,
    tools: [<SlackIcon key="s" />, <NotionIcon key="n" />, <GithubIcon key="g" />],
    task: "Launch the new pricing page by Friday",
    status: "running",
    cost: 0.42,
    rate: 0.012,
    from: 14,
    children: [
      {
        id: "research",
        name: "Researcher",
        model: "Sonnet 5.5",
        avatar: <ClaudeMark />,
        tools: [<NotionIcon key="n" />, <HubspotIcon key="h" />],
        task: "Compare the pricing of five competitors",
        status: "done",
        cost: 0.31,
        from: 13,
        to: 6,
        steps: [
          step("Read the pricing pages of Linear and Notion", <NotionIcon />, 84),
          step("Pull win/loss notes on price from HubSpot", <HubspotIcon />, 112),
          step("Compare seats, limits and annual discounts", <NotionIcon />, 96),
          step("Write the comparison table", <NotionIcon />, 128),
        ],
      },
      {
        id: "copy",
        name: "Writer",
        model: "Sonnet 5.5",
        avatar: <ClaudeMark />,
        tools: [<NotionIcon key="n" />, <FigmaIcon key="f" />],
        task: "Write the copy for the three plans",
        status: "waiting",
        cost: 0.18,
        from: 12,
        ask: "Formal or friendly plan names? The friendly drafts are in Notion – approve to go with those.",
        steps: [
          step("Draft names and taglines for the plans", <NotionIcon />, 142),
          step("Fit the copy into the Figma layout", <FigmaIcon />, 205),
          step("Ask: formal or friendly plan names?", <SlackIcon />, undefined, "waiting"),
        ],
      },
      {
        id: "build",
        name: "Coder",
        model: "GPT-6 Sol",
        avatar: <OpenAIMark />,
        tools: [<GithubIcon key="g" />, <StripeIcon key="s" />, <FigmaIcon key="f" />],
        task: "Build the page and wire up checkout",
        status: "running",
        cost: 0.64,
        rate: 0.024,
        from: 11,
        steps: [
          step("Build the page from the Figma frames", <FigmaIcon />, 248),
          step("Create the three prices in Stripe", <StripeIcon />, 61),
          step("Wire the checkout buttons", <GithubIcon />, 174),
          step("Open a pull request", <GithubIcon />, undefined, "running"),
        ],
        children: [
          {
            id: "tests",
            name: "Tester",
            model: "GPT-6 Mini",
            avatar: <OpenAIMark />,
            tools: [<GithubIcon key="g" />, <StripeIcon key="s" />],
            task: "Run the checkout tests",
            status: "running",
            cost: 0.07,
            rate: 0.006,
            from: 3,
            steps: [
              step("Write 14 checkout tests", <GithubIcon />, 92),
              step("Run them against Stripe test mode", <StripeIcon />, undefined, "running"),
              step("Report the results on the pull request", <GithubIcon />, undefined, "queued"),
            ],
          },
        ],
      },
    ],
  },
  {
    id: "support",
    name: "Support lead",
    model: "Sonnet 5.5",
    avatar: <ClaudeMark />,
    tools: [<HubspotIcon key="h" />, <SlackIcon key="s" />],
    task: "Answer the 48 open tickets in the queue",
    status: "running",
    cost: 0.12,
    rate: 0.006,
    from: 26,
    children: [
      {
        id: "triage",
        name: "Triage",
        model: "Gemini 3.8 Flash",
        avatar: <GeminiMark />,
        tools: [<HubspotIcon key="h" />],
        task: "Sort the tickets by product and urgency",
        status: "done",
        cost: 0.04,
        from: 26,
        to: 21,
        steps: [
          step("Read the 48 new tickets", <HubspotIcon />, 64),
          step("Tag them by product", <HubspotIcon />, 88),
          step("Route 19 to billing, 11 to bugs", <SlackIcon />, 37),
        ],
      },
      {
        id: "billing",
        name: "Billing",
        model: "Sonnet 5.5",
        avatar: <ClaudeMark />,
        tools: [<StripeIcon key="s" />, <HubspotIcon key="h" />],
        task: "Reply to 19 questions about invoices",
        status: "running",
        cost: 0.38,
        rate: 0.018,
        from: 20,
        steps: [
          step("Look up 19 invoices in Stripe", <StripeIcon />, 142),
          step("Refund 3 double charges", <StripeIcon />, 58),
          step("Reply to 12 tickets", <HubspotIcon />, 316),
          step("Reply to the last 7 tickets", <HubspotIcon />, undefined, "running"),
        ],
      },
      {
        id: "bugs",
        name: "Bug reports",
        model: "GPT-6 Mini",
        avatar: <OpenAIMark />,
        tools: [<GithubIcon key="g" />, <HubspotIcon key="h" />],
        task: "Reproduce and file 11 bug reports",
        status: "running",
        cost: 0.22,
        rate: 0.012,
        from: 18,
        steps: [
          step("Reproduce the export bug", <GithubIcon />, 204),
          step("File 6 issues on GitHub", <GithubIcon />, 96),
          step("Reproduce the last 5 reports", <GithubIcon />, undefined, "running"),
        ],
      },
      {
        id: "escalate",
        name: "Escalation",
        model: "Sonnet 5.5",
        avatar: <ClaudeMark />,
        tools: [<SlackIcon key="s" />],
        task: "Hand upset customers to a human",
        status: "queued",
        cost: 0,
        from: 0,
        steps: [step("Wait for triage to flag upset customers", <SlackIcon />, undefined, "queued")],
      },
    ],
  },
  {
    id: "release",
    name: "Release manager",
    model: "GPT-6 Sol",
    avatar: <OpenAIMark />,
    tools: [<GithubIcon key="g" />, <SlackIcon key="s" />],
    task: "Ship version 2.4 to the App Store",
    status: "running",
    cost: 0.27,
    rate: 0.006,
    from: 38,
    children: [
      {
        id: "notes",
        name: "Changelog",
        model: "Sonnet 5.5",
        avatar: <ClaudeMark />,
        tools: [<GithubIcon key="g" />, <NotionIcon key="n" />],
        task: "Write the release notes from 42 commits",
        status: "done",
        cost: 0.09,
        from: 37,
        to: 33,
        steps: [
          step("Read 42 commits since 2.3", <GithubIcon />, 71),
          step("Group them into features and fixes", <NotionIcon />, 54),
          step("Write the notes in 8 languages", <NotionIcon />, 118),
        ],
      },
      {
        id: "ios",
        name: "iOS build",
        model: "GPT-6 Mini",
        avatar: <OpenAIMark />,
        tools: [<GithubIcon key="g" />],
        task: "Sign and upload the iOS build",
        status: "failed",
        cost: 0.06,
        from: 32,
        to: 29,
        error: "The signing certificate expired yesterday. A new one is in the keychain – retry to sign with it.",
        steps: [
          step("Build the release archive", <GithubIcon />, 132),
          step("Sign it – the certificate expired", <GithubIcon />, 4, "failed"),
          step("Upload to App Store Connect", <GithubIcon />, undefined, "stopped"),
        ],
      },
      {
        id: "shots",
        name: "Screenshots",
        model: "Gemini 3.8 Flash",
        avatar: <GeminiMark />,
        tools: [<FigmaIcon key="f" />],
        task: "Render the store screenshots in 8 languages",
        status: "done",
        cost: 0.15,
        from: 32,
        to: 24,
        steps: [
          step("Export the frames from Figma", <FigmaIcon />, 46),
          step("Render 48 screenshots", <FigmaIcon />, 312),
          step("Check text that runs over", <FigmaIcon />, 101),
        ],
      },
    ],
  },
  {
    id: "report",
    name: "Market analyst",
    model: "Gemini 3.8 Pro",
    avatar: <GeminiMark />,
    tools: [<NotionIcon key="n" />, <SlackIcon key="s" />],
    task: "Write the weekly competitor report",
    status: "done",
    cost: 0.21,
    from: 124,
    to: 82,
    children: [
      {
        id: "scrape",
        name: "Scraper",
        model: "Gemini 3.8 Flash",
        avatar: <GeminiMark />,
        tools: [<NotionIcon key="n" />],
        task: "Read the changelogs of 12 competitors",
        status: "done",
        cost: 0.08,
        from: 122,
        to: 108,
        steps: [
          step("Read 12 changelogs", <NotionIcon />, 512),
          step("Save 31 changes to Notion", <NotionIcon />, 288),
        ],
      },
      {
        id: "reviews",
        name: "Analyst",
        model: "Sonnet 5.5",
        avatar: <ClaudeMark />,
        tools: [<HubspotIcon key="h" />, <NotionIcon key="n" />],
        task: "Summarize 300 new reviews on G2",
        status: "done",
        cost: 0.34,
        from: 118,
        to: 95,
        steps: [
          step("Read 300 reviews", <NotionIcon />, 702),
          step("Match them to deals in HubSpot", <HubspotIcon />, 410),
          step("Write the five themes", <NotionIcon />, 268),
        ],
      },
      {
        id: "edit",
        name: "Editor",
        model: "Opus 5.5",
        avatar: <ClaudeMark />,
        tools: [<NotionIcon key="n" />, <SlackIcon key="s" />],
        task: "Turn the notes into a two-page brief",
        status: "done",
        cost: 0.19,
        from: 94,
        to: 83,
        steps: [
          step("Write the two-page brief", <NotionIcon />, 486),
          step("Post it to #market", <SlackIcon />, 3),
        ],
      },
    ],
  },
];

const RESOLVE_SECONDS = 4;

type Action = { action: FleetResolve; at: number };

function fleetAt(elapsed: number, origin: number, actions: Record<string, Action>): FleetAgent[] {
  const update = (agent: DemoAgent): FleetAgent => {
    const resolved = actions[agent.id];
    let status: FleetStatus = agent.status;
    let steps = agent.steps;
    let cost = (agent.cost ?? 0) + (agent.status === "running" ? (agent.rate ?? 0) * elapsed : 0);
    let ended = agent.to === undefined ? undefined : origin - agent.to * 60000;
    if (resolved) {
      const positive = resolved.action === "approve" || resolved.action === "retry";
      const since = Math.min(elapsed - resolved.at, RESOLVE_SECONDS);
      status = positive ? (elapsed - resolved.at < RESOLVE_SECONDS ? "running" : "done") : "stopped";
      const stepStatus: FleetStatus = positive ? (status === "done" ? "done" : "running") : "stopped";
      steps = steps?.map((item) =>
        item.status === "waiting" || item.status === "failed"
          ? { ...item, status: stepStatus }
          : item.status === "stopped"
            ? { ...item, status: positive ? (status === "done" ? "done" : "queued") : "stopped" }
            : item,
      );
      if (positive) cost += since * 0.01;
      ended = status === "running" ? undefined : origin + (resolved.at + (positive ? RESOLVE_SECONDS : 0)) * 1000;
    }
    return {
      ...agent,
      status,
      steps,
      cost,
      started: agent.status === "queued" ? undefined : origin - agent.from * 60000,
      ended,
      children: agent.children?.map(update),
    };
  };
  return base.map(update);
}

const ROTATE = 4200;

export default function AgentFleetDemo() {
  const [origin] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);
  const [actions, setActions] = useState<Record<string, Action>>({});
  const [open, setOpen] = useState<string | null>(base[0].id);
  const paused = useRef(false);

  useEffect(() => {
    const clock = window.setInterval(() => setElapsed((Date.now() - origin) / 1000), 200);
    const rotation = window.setInterval(() => {
      if (paused.current) return;
      setOpen((current) => base[(base.findIndex((agent) => agent.id === current) + 1) % base.length].id);
    }, ROTATE);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(rotation);
    };
  }, [origin]);

  return (
    <div className="agf-demo" onPointerDown={(event) => { if ((event.target as HTMLElement).closest(".ui-agfc__sub, .ui-agf__sub")) paused.current = true; }}>
      <AgentFleet
        title="Fleet"
        agents={fleetAt(elapsed, origin, actions)}
        onResolve={(agent, action) => setActions((current) => ({ ...current, [agent.id]: { action, at: (Date.now() - origin) / 1000 } }))}
        open={open}
        onOpenChange={(id) => { paused.current = true; setOpen(id); }} />
    </div>
  );
}
