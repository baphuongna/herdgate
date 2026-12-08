import { createInterface } from "node:readline";
import { plain } from "./herdr.mjs";
import { readBrief, workflows } from "./control.mjs";

const HELP = `
 advisor <brief> | committee <brief> | handoff <brief>
 space <advisor|committee|handoff> <brief>  (dedicated Herdr Space; full-size panes)
 handoff-tree <branch> <brief>  (worktree Space; base HEAD; no automatic merge or removal)
 send <id> <brief> | send-new <id> <brief>  (after inspecting an uncertain prior send)
 read <id> | report <id> [request-id] | focus <id> | keys <id> <key>... | interrupt <id>
 close <id> yes | restore <id> | list | help | q
 Use @/absolute/path for a multiline brief. Ctrl+C closes this panel only.`;

const MAX_ROWS = 18;

// The automatic retire decision as the dashboard shows it; never its cause.
const autoRetire = w => {
  const auto = w.request?.autoRetire;
  if (!auto) return "";
  const state = auto.skipped ? ` (held: ${auto.skipped})` : auto.stopped ? ` (stopped: ${auto.stopped})` : "";
  return auto.dueAt ? ` · auto-retire in ${Math.max(1, Math.ceil((auto.dueAt - Date.now()) / 60_000))}m${state}`
    : auto.waiting === "keep" ? " · keep open" : auto.waiting === "disabled" ? " · auto-retire off" : "";
};

/** Render the status payload: workers grouped by workflow. Committee shows
 *  its members as one indented block; single-worker workflows stay flat. */
export function renderStatus({ online, workers, errorDetail }) {
  const groups = [];
  for (const w of workers) {
    const group = groups.find(g => g.workflowId === w.workflowId);
    if (group) group.members.push(w);
    else groups.push({ workflowId: w.workflowId, label: w.mode ?? "workflow", members: [w] });
  }
  const shown = [];
  let rows = 0;
  for (const group of groups) {
    if (rows >= MAX_ROWS) break;
    shown.push(group);
    rows += group.members.length;
  }
  const row = (w, member) => {
    const elsewhere = w.tabId && w.parent?.tabId && w.tabId !== w.parent.tabId;
    const space = w.workspaceId && w.parent?.workspaceId && w.workspaceId !== w.parent.workspaceId ? ` in Space ${w.workspaceId}` : "";
    const tab = elsewhere ? ` @ ${w.tabId}${space}` : "";
    const branch = w.branch ? ` ⎇ ${w.branch}` : "";
    const detail = `${w.paneId ?? "—"}${tab}${branch}${!member && w.parent ? ` ← ${w.parent.paneId}` : ""}${w.request ? ` · ${w.request.phase}${w.request.interruptRequested ? " / interrupt sent" : ""}${w.request.delivery ? ` / return ${w.request.delivery.phase}${w.request.delivery.waiting ? ` (${w.request.delivery.waiting})` : ""}` : ""}${autoRetire(w)}` : ""}${w.error ? ` · ${w.errorStage ? `${w.errorStage}: ` : ""}${w.error}${w.cleanup ? ` / ${w.cleanup}` : ""}` : ""}`;
    const warning = w.attention ? ` · ${w.attention}` : "";
    return member
      ? `   ↳ ${w.id.slice(0, 8)} ${w.role.padEnd(8)} ${w.status.padEnd(15)} ${detail}${warning}`
      : ` ${w.id.slice(0, 8)} ${w.workflowId.slice(0, 8)} ${w.role.padEnd(8)} ${w.status.padEnd(15)} ${detail}${warning}`;
  };
  return ["Herdgate Agents — Herdr lifecycle (not task success)",
    ...(!online ? [`Herdr unavailable${errorDetail ? ` (${errorDetail})` : ""}; displayed rows are stale.`] : []),
    ...(!workers.length ? [" No managed agents in this session."]
      : shown.flatMap(group => group.members.length > 1
        ? [` ${group.workflowId.slice(0, 8)} ${group.label} (${group.members.length})${group.members[0].parent ? ` ← ${group.members[0].parent.paneId}` : ""}`, ...group.members.map(w => row(w, true))]
        : [row(group.members[0], false)])),
    ...(workers.length - rows > 0 ? [` … ${workers.length - rows} older workers not shown`] : [])].map(plain).join("\n");
}

export async function panel(control, initial) {
  const tty = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const ui = createInterface({ input: process.stdin, output: process.stdout, terminal: tty, historySize: 0, prompt: "agents> " });
  // The popup title can be visible before the first status fetch completes.
  // Attach the consumer now so early Enter presses are queued, not dropped.
  const lines = ui[Symbol.asyncIterator]();
  let closed = false;
  let busy = false;
  let printing = false;
  let last = "";
  const startMode = Object.hasOwn(workflows, initial) ? initial : null;
  let mode = startMode;
  const ask = () => { if (!closed) ui.prompt(true); };
  function print(text) {
    if (closed) return;
    if (tty) process.stdout.write("\r\x1b[2K");
    console.log(text);
  }
  async function refresh(force = false) {
    if (closed || printing) return;
    printing = true;
    try {
      const next = renderStatus(await control.status());
      if (next !== last || force) { last = next; print(next); ask(); }
    } catch (error) { print(plain(error.message)); ask(); }
    finally { printing = false; }
  }
  const stop = () => { closed = true; ui.close(); };
  ui.on("SIGINT", stop);
  ui.on("close", () => { closed = true; });
  const text = value => value.startsWith("@") ? readBrief(value.slice(1)) : value;
  const timer = setInterval(() => { if (!busy && !ui.line) void refresh(); }, 2_000);
  try {
    await refresh(true);
    print(mode ? `New ${mode}: enter its brief or @/absolute/path; q cancels.` : HELP);
    ask();
    for await (const raw of lines) {
      const line = raw.trim();
      if (["q", "quit"].includes(line)) break;
      if (!line) { ask(); continue; }
      busy = true;
      try {
        if (mode) {
          const res = await control.start(mode, text(line));
          // Reveal the new splits or the Agents tab in the tab strip.
          if (res.ok) break;
          mode = null;
          print("Not all workers launched; inspect their states.");
        } else {
          const [, verb, rest = ""] = /^(\S+)(?:\s+([\s\S]+))?$/.exec(line);
          const [, target, extra = ""] = /^(\S*)(?:\s+([\s\S]+))?$/.exec(rest);
          if (Object.hasOwn(workflows, verb) || verb === "handoff-tree" || verb === "space") {
            if (verb === "handoff-tree" && (!target || !extra)) throw new Error("Use handoff-tree <branch> <brief>");
            if (verb === "space" && (!Object.hasOwn(workflows, target) || !extra)) throw new Error("Use space <advisor|committee|handoff> <brief>");
            const res = verb === "handoff-tree"
              ? await control.start("handoff", text(extra), { branch: target })
              : await control.start(verb === "space" ? target : verb, text(verb === "space" ? extra : rest), { space: verb === "space" });
            if (res.ok) {
              // The human asked for a Space: show it instead of the caller's tab.
              if (verb === "space") await control.run("focus", res.workers[0].id);
              break;
            }
            print("Not all workers launched; inspect their states.");
          } else if (verb === "help") print(HELP);
          else if (verb === "list") await refresh(true);
          else if (verb === "report") {
            const { reportPath, transcriptPath, phase, result, progress } = await control.report(target, extra || undefined);
            print(plain(JSON.stringify({ reportPath, transcriptPath, phase, result, progress }, null, 2)));
          } else if (["send", "send-new", "read", "focus", "keys", "interrupt", "close", "restore"].includes(verb)) {
            const command = verb === "send-new" ? "send" : verb;
            const value = command === "send" ? text(extra) : command === "keys" ? extra.split(/\s+/).filter(Boolean) : undefined;
            const res = await control.run(command, target, value, { yes: extra === "yes", replace: verb === "send-new" });
            if (command === "focus") break;
            if (command === "read") print(res.text || "(No visible terminal text)");
            else if (!res.ok) print("Operation failed; inspect worker state.");
            else print("Herdr accepted the control command.");
          } else print("Unknown command. Type help.");
        }
        await refresh();
      } catch (error) { print(plain(error.message)); }
      finally { busy = false; }
      ask();
    }
  } finally { clearInterval(timer); stop(); }
}
