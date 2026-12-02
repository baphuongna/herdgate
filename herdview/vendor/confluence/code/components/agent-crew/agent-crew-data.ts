type Status = "idle" | "active" | "done" | "waiting" | "paused";
export type Tool = "linear" | "github" | "search" | "code" | "check" | "docs" | "database";
export type CrewAgent = {
  name: string;
  branch: number;
  mark: string;
  model?: string;
  tools?: Tool[];
  task: string;
  capacity: number;
  used: number;
  status: Status;
  activity: string;
  handoff?: { sender: string; text: string };
};
type Change = [agent: number, status: Status, activity: string, used: number, note?: string];
type Beat = { changes: Change[]; send?: [from: number, to: number] };
type Project = { name: string; agents: CrewAgent[]; beats: Beat[] };
const agent = (name: string, branch: number, mark: string, task: string, used: number, capacity: number, model?: string, tools?: Tool[]): CrewAgent => ({
  name, branch, mark, task, used, capacity, model, tools, status: "idle", activity: model ? "Waiting for work" : "Idle",
});

export const projects: Project[] = [
  {
    name: "Fix the checkout crash",
    agents: [
      agent("Lead", -1, "000111101", "Fix the checkout crash on empty carts, get it reviewed and merged", 36, 200, "Claude Opus", ["linear", "github"]),
      agent("Researcher", 0, "111010101", "Find the crash in the checkout flow", 8, 200, "Claude Sonnet", ["search", "linear"]),
      agent("Web search", 1, "010111111", "Look up reports of checkout crashes", 1, 64),
      agent("Coder", 0, "101101010", "Patch the empty-cart case and open a pull request", 12, 200, "Claude Sonnet", ["code", "github"]),
      agent("Linter", 3, "000101111", "Check the patch against the project’s lint rules", .96, 32),
      agent("Test runner", 3, "101111010", "Run the checkout tests", 3, 64),
      agent("Reviewer", 0, "010111101", "Review the checkout patch and its tests", 6, 200, "Claude Opus", ["github", "docs"]),
      agent("Docs writer", 6, "111010111", "Write a short release note for the fix", 6, 128),
    ],
    beats: [
      { changes: [[0,"active","Planning the fix",36]] },
      { send: [0,1], changes: [[0,"active","Delegating",44],[1,"active","Reading the bug report",46,"Find the crash"]] },
      { send: [1,2], changes: [[1,"active","Tracing cart.ts",68],[2,"active","Searching docs",18]] },
      { send: [2,1], changes: [[2,"done","Found 3 matches",26],[1,"active","Comparing reports",88,"3 matching reports"]] },
      { send: [1,0], changes: [[1,"done","Found the cause",104],[0,"active","Assigning the patch",54,"Root cause: cart.ts:142"]] },
      { send: [0,3], changes: [[0,"active","Watching the patch",58],[3,"active","Editing cart.ts",138]] },
      { send: [3,4], changes: [[3,"active","Checking the patch",150],[4,"active","Checking the diff",11]] },
      { send: [3,5], changes: [[4,"done","All clean",15],[5,"active","Running 214 tests",36]] },
      { send: [5,3], changes: [[5,"done","All 214 pass",47],[3,"done","Opened PR #482",172,"214/214 pass"]] },
      { send: [3,6], changes: [[6,"active","Checking the tests",94,"Review PR #482"],[7,"active","Writing the release note",36]] },
      { send: [6,0], changes: [[6,"done","Approved the patch",106],[7,"done","Release note ready",45],[0,"waiting","Merge PR #482?",66,"Approved – ready to merge"]] },
    ],
  },
  {
    name: "Write the launch post",
    agents: [
      agent("Editor", -1, "000111101", "Plan and approve the launch post", 24, 200, "Claude Opus", ["docs", "linear"]),
      agent("Researcher", 0, "111010101", "Collect launch facts and examples", 8, 200, "Claude Sonnet", ["search"]),
      agent("Writer", 0, "101101010", "Draft the announcement from the launch brief", 8, 200, "Claude Sonnet", ["docs"]),
      agent("Fact checker", 2, "000101111", "Check every claim against the brief", 1, 64),
      agent("SEO", 2, "101111010", "Review the title and meta description", .64, 32),
    ],
    beats: [
      { changes: [[0,"active","Outlining the post",24]] },
      { send: [0,1], changes: [[1,"active","Gathering launch facts",54],[0,"active","Reviewing the outline",38]] },
      { send: [1,0], changes: [[1,"done","Brief ready",92],[0,"active","Passing on the brief",48,"Launch brief ready"]] },
      { send: [0,2], changes: [[2,"active","Writing the draft",108,"Draft the announcement"]] },
      { send: [2,3], changes: [[2,"active","Tightening the intro",148],[3,"active","Checking claims",28],[4,"active","Reviewing metadata",18]] },
      { send: [2,0], changes: [[3,"done","All claims verified",42],[4,"done","Metadata ready",24],[2,"done","Draft ready",171],[0,"waiting","Publish the launch post?",64,"Draft ready to publish"]] },
    ],
  },
  {
    name: "Migrate to Postgres 17",
    agents: [
      agent("Lead", -1, "000111101", "Coordinate the database migration and verify the result", 32, 200, "Claude Opus", ["database", "github"]),
      agent("Planner", 0, "111010101", "Prepare the migration runbook", 76, 200, "Claude Sonnet", ["docs"]),
      agent("Migrator", 0, "101101010", "Execute the migration steps", 8, 200, "Claude Sonnet", ["database", "code"]),
      agent("Backup", 2, "000101111", "Verify the backup before migration", .64, 32),
      agent("Verifier", 2, "101111010", "Check the migrated tables", 1, 64),
      agent("Monitor", 0, "010111101", "Watch latency during the migration", 8, 64, "Claude Haiku", ["check"]),
    ],
    beats: [
      { changes: [[0,"active","Reading the runbook",32],[1,"done","Plan with 7 steps",76],[5,"active","p95 at 84ms",8]] },
      { send: [1,0], changes: [[0,"active","Scheduling the migration",52,"Runbook approved"]] },
      { send: [0,2], changes: [[2,"active","Preparing the copy",92],[3,"active","Taking a snapshot",14]] },
      { send: [3,2], changes: [[3,"done","Snapshot verified",25],[2,"active","Step 4 of 7",134,"Backup verified"]] },
      { send: [2,4], changes: [[0,"active","Watching the copy",64],[2,"active","Step 6 of 7",171],[4,"active","Checking 64 tables",32],[5,"active","p95 at 91ms",31]] },
      { send: [2,0], changes: [[4,"done","64 tables verified",51],[5,"done","Latency stable",39],[2,"done","Migration complete",188],[0,"waiting","Switch to Postgres 17?",71,"Checks passed – ready to switch"]] },
    ],
  },
];

export function crewRoute(agents: CrewAgent[], [sender, receiver]: [number, number]) {
  function lineage(id: number) {
    const route = [];
    for (let next = id; next >= 0; next = agents[next].branch) route.push(next);
    return route;
  }

  const from = lineage(sender);
  const to = lineage(receiver);
  const shared = from.find((id) => to.includes(id))!;
  return [...from.slice(0, from.indexOf(shared) + 1), ...to.slice(0, to.indexOf(shared)).reverse()];
}

export function crewAt(project: Project, step: number, decision?: "approve" | "decline") {
  const agents = project.agents.slice();
  for (const beat of project.beats.slice(0, step + 1)) {
    for (const [id, status, activity, used, note] of beat.changes) {
      const sender = beat.send && beat.send[1] === id ? agents[beat.send[0]].name : undefined;
      agents[id] = { ...agents[id], status, activity, used, handoff: note && sender ? { sender, text: note } : agents[id].handoff };
    }
  }
  if (decision && agents[0].status === "waiting") {
    agents[0] = { ...agents[0], status: decision === "approve" ? "done" : "paused", activity: decision === "approve" ? "Approved" : "Changes requested" };
  }
  return agents;
}
