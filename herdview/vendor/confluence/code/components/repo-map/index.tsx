const tiles = [
  { name: "app/page.tsx", rows: 180, span: "col-span-3 row-span-2", agent: "A", tone: "bg-primary/25" },
  { name: "lib/auth.ts", rows: 120, span: "col-span-2 row-span-2", agent: "B", tone: "bg-sky-400/20" },
  { name: "lib/db.ts", rows: 90, span: "col-span-2", agent: "", tone: "bg-raised" },
  { name: "ui/button.tsx", rows: 60, span: "col-span-1", agent: "", tone: "bg-raised" },
  { name: "README", rows: 40, span: "col-span-1", agent: "", tone: "bg-raised" },
  { name: "tests", rows: 150, span: "col-span-2 row-span-2", agent: "C", tone: "bg-accent/20" },
];
export function RepoMap() {
  return (
    <div className="w-[28rem] max-w-full text-left text-[12px]">
      <div className="mb-2 flex justify-between text-[11px] text-muted"><span>confluence / src</span><span>3 agents editing</span></div>
      <div className="grid h-56 grid-cols-6 grid-rows-4 gap-1">{tiles.map((tile) => (
        <div key={tile.name} className={"relative overflow-hidden rounded-md border border-line p-2 " + tile.span + " " + tile.tone}>
          <p className="truncate text-[10px] font-medium">{tile.name}</p><p className="text-[9px] text-muted">{tile.rows} lines</p>
          {tile.agent && <span className="absolute right-1.5 bottom-1.5 grid size-5 place-items-center rounded-full bg-canvas text-[10px] text-ink">{tile.agent}</span>}
        </div>
      ))}</div>
    </div>
  );
}
