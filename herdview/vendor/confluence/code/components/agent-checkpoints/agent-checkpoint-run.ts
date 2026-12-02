const script = [
  { name: "Read the brief", icon: "slack", seconds: 9, cents: 2 },
  { name: "Scaffolded the pricing page", icon: "github", seconds: 21, cents: 6, files: 4 },
  { name: "Wrote the plan copy", icon: "notion", seconds: 17, cents: 5, files: 1 },
  { name: "Built the pricing table", icon: "figma", seconds: 34, cents: 11, files: 3 },
  { name: "Added Stripe checkout", icon: "stripe", seconds: 41, cents: 14, files: 5 },
  { name: "Tests failing – 4 of 12", icon: "github", seconds: 26, cents: 4 },
  { name: "Switched to Stripe Elements", icon: "stripe", seconds: 38, cents: 12, files: 3 },
  { name: "Tests pass – 12 of 12", icon: "github", seconds: 24, cents: 4 },
  { name: "Opened the pull request", icon: "github", seconds: 11, cents: 3, files: 1 },
] as const;

type Row = (typeof script)[number] & {
  step: number;
  elapsed: number;
  parent: number;
  lane: number;
  fork: boolean;
  status: "running" | "done" | "failed" | "stopped";
};

type Action = { type: "tick" | "restart" } | { type: "rewind"; index: number };

function append(rows: Row[], step: number, parent: number, fork = false): Row[] {
  const previous = rows.at(-1);
  return [...rows, {
    ...script[step], step, parent, fork,
    elapsed: (previous?.elapsed ?? 0) + script[step].seconds,
    lane: fork ? Math.max(...rows.map((row) => row.lane)) + 1 : (previous?.lane ?? 0),
    status: "running",
  }];
}

export const initialRun = append([], 0, -1);

export function checkpointRun(rows: Row[], action: Action): Row[] {
  if (action.type === "restart") return initialRun;
  const head = rows.length - 1;
  const current = rows[head];
  if (action.type === "rewind") {
    if (!rows[action.index] || action.index >= head) return rows;
    return append([...rows.slice(0, head), { ...current, status: "stopped" }], 6, action.index, true);
  }
  if (current.status === "running") {
    return [...rows.slice(0, head), { ...current, status: current.step === 5 ? "failed" : "done" }];
  }
  if (current.step === 8) return rows;
  if (current.step === 5) return append(rows, 6, head - 2, true);
  return append(rows, current.step + 1, head);
}

export function activeCheckpoints(rows: Row[]) {
  const active = new Set<number>();
  for (let i = rows.length - 1; i >= 0; i = rows[i].parent) active.add(i);
  return active;
}
