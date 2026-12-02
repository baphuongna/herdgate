const sessions = [
  { name: "Morning", limit: "40% used", tasks: ["Sync invoices", "Draft report", "Tag cleanup"], color: "bg-primary" },
  { name: "Midday", limit: "72% used", tasks: ["Review center", "Competitor scan"], color: "bg-sky-400" },
  { name: "Evening", limit: "12% used", tasks: ["Nightly recap"], color: "bg-accent" },
];
export function ScheduledRuns() {
  return (
    <div className="w-[28rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex justify-between"><p className="font-medium">Scheduled runs</p><span className="text-[11px] text-muted">This week</span></div>
      <div className="mt-4 space-y-2">{sessions.map((session) => (
        <div key={session.name} className="rounded-lg border border-line bg-canvas p-2.5">
          <div className="flex items-center justify-between"><span className="font-medium">{session.name} <span className="ml-1 text-[10px] text-muted">{session.limit}</span></span><span className={"size-1.5 rounded-full " + session.color} /></div>
          <div className="mt-2 flex flex-wrap gap-1">{session.tasks.map((task) => <span key={task} className="rounded bg-raised px-2 py-1 text-[10px] text-muted">{task}</span>)}</div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-raised"><span className={"block h-full rounded-full " + session.color} style={{ width: session.limit.startsWith("72") ? "72%" : session.limit.startsWith("40") ? "40%" : "12%" }} /></div>
        </div>
      ))}</div>
      <p className="mt-3 text-[11px] text-muted">Big tasks are split across sessions to stay under the limit.</p>
    </div>
  );
}
