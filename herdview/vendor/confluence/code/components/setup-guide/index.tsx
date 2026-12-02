export function SetupGuide() {
  const groups = [
    { title: "Account", done: true, tasks: ["Create workspace"] },
    { title: "Connect", done: false, tasks: ["Add GitHub", "Invite teammates"] },
    { title: "Go live", done: false, tasks: ["Set a budget", "Start first run"] },
  ];
  return (
    <div className="w-[24rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex justify-between"><p className="font-medium">Set up your workspace</p><span className="text-[11px] text-muted">1 / 6</span></div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised"><span className="block h-full w-1/6 rounded-full bg-primary" /></div>
      <div className="mt-4 space-y-2">{groups.map((group) => (
        <details key={group.title} className="group rounded-lg border border-line bg-canvas p-2.5" open={!group.done}>
          <summary className="flex cursor-pointer list-none items-center gap-2"><span className={"size-4 rounded-full border " + (group.done ? "border-primary bg-primary" : "border-line")} /><span className={group.done ? "text-muted line-through" : ""}>{group.title}</span><span className="ml-auto text-[10px] text-muted">{group.done ? "Done" : group.tasks.length + " tasks"}</span></summary>
          <ul className="mt-2 space-y-1 pl-6 text-[11px] text-muted">{group.tasks.map((task) => <li key={task}>{task}</li>)}</ul>
        </details>
      ))}</div>
    </div>
  );
}
