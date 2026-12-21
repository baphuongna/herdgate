// The text the `herdgate agents` commands print: a pure function over the record a command returned, so
// what a line says is tested by calling it (test/agents-pane-turn.test.ts), not by reading delegate.mjs.
import { paths, plain } from "./herdr.mjs";
import { describeRetry } from "./policy.mjs";
import { handoffLine } from "./handoffs.mjs";
import { reviewLine } from "./review-index.mjs";
const short = id => String(id ?? "").slice(0, 8);
// Local time, to the second: the operator reads a timeline against their clock.
const clock = at => { const d = new Date(at); const p = n => String(n).padStart(2, "0"); return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };

const indent = (text, pad = "   ") => String(text ?? "").split("\n").map(l => l.trim() ? `${pad}${l}` : "").join("\n");
const where = w => `${[w.tabId && w.tabId !== w.parent?.tabId ? w.tabId : "", w.paneId].filter(Boolean).join("/")}${w.spaceId && w.spaceId !== w.parent?.workspaceId ? ` Space ${w.spaceId}` : ""}`;
const retireNote = auto => auto?.dueAt ? ` · auto-retire in ${Math.max(1, Math.ceil((auto.dueAt - Date.now()) / 60_000))}m`
  + (auto.skipped ? ` (held: ${auto.skipped})` : auto.stopped ? ` (stopped: ${auto.stopped})` : "")
  : auto?.waiting === "keep" ? " · keep open" : auto?.waiting === "sibling_hold" ? " · a held sibling keeps the workflow" : auto?.waiting === "disabled" ? " · auto-retire off" : "";
// The verification bound to the request (compact form): what was proven about a report, never a verdict.
const check = v => !v ? "" : ` · verify ${v.status} (${v.source ?? "run"})${v.headMatch === false ? ", HEAD differs from the request's tree at its end" : ""}`;
const tally = s => s ? ` · ${s.pass ?? 0} pass, ${s.fail ?? 0} fail, ${s.timeout ?? 0} timeout, ${s.refused ?? 0} refused, ${s.skipped ?? 0} skipped` : "";
// One line of what a request used (O.7 §3), as Pi computed it: the cost is its price-table arithmetic, never a bill.
const whole = n => Number.isFinite(n) ? n.toLocaleString("en-US") : "unknown";
const usageLine = u => !u ? "usage unknown" : `${u.turns} turn${u.turns === 1 ? "" : "s"}${u.turnsWithoutUsage ? ` (${u.turnsWithoutUsage} without usage)` : ""}${u.model ? ` · ${u.model}${u.thinking ? ` ${u.thinking}` : ""}` : ""}`
  + ` · ${whole(u.totalTokens)} tokens (in ${whole(u.inputTokens)}, out ${whole(u.outputTokens)}, cache read ${whole(u.cacheReadTokens)}, write ${whole(u.cacheWriteTokens)}, reasoning ${whole(u.reasoningTokens)})`
  + ` · cost ${u.cost ? `$${u.cost.total.toFixed(4)} (${u.cost.basis === "pi-price-table" ? "Pi's price table, not an invoice" : u.cost.basis === "provider" ? "the provider's figure" : "mixed: Pi's table and the provider's"})` : "unknown"}`
  + ` · context ${whole(u.contextUsed)} / ${whole(u.contextLimit)} · ${u.toolCalls} tool call${u.toolCalls === 1 ? "" : "s"}, ${u.toolErrors} error${u.toolErrors === 1 ? "" : "s"}, ${u.compactions} compaction${u.compactions === 1 ? "" : "s"}`
  + `${u.startedAt ? ` · ${clock(Date.parse(u.startedAt))} → ${u.endedAt ? clock(Date.parse(u.endedAt)) : "…"}` : ""}${u.complete ? "" : " · incomplete"}`;
function line(w) {
  const retry = r => !r ? "" : r.stopped ? ` · retry stopped (${r.stopped})` : r.phase === "scheduled" && r.dueAt > Date.now()
    ? ` · ${describeRetry(r)} at ${clock(r.dueAt)}${r.skipped ? ` (held: ${r.skipped})` : ""}` : ` · ${describeRetry(r)}`;
  const request = (w.request ? ` · ${w.request.phase}${w.request.source === "pane" ? " (typed in the pane)" : ""}${w.request.interruptRequested ? " / interrupt sent" : ""}${w.request.delivery
    ? ` · return ${w.request.delivery.phase}${w.request.delivery.waiting ? ` (${w.request.delivery.waiting})` : ""}` : ""}${retry(w.request.retry)}${w.request.retirement ? ` · retired by ${w.request.retirement.by}` : ""}${retireNote(w.request.autoRetire)}${check(w.request.verification)}` : "") + (w.hold ? ` · held${w.hold.expired ? " (expired)" : w.hold.mode === "until" ? ` until ${w.hold.untilText}` : w.hold.mode === "next-result" ? " until its next result" : " (unhold <id> to release)"}` : "") + (w.takesOver ? ` · takes over ${short(w.takesOver.id)}` : w.handedOff ? ` · handed off to ${short(w.handedOff.to)}` : "");
  const session = w.sessionModel?.model ? ` · ${w.sessionModel.model}${w.sessionModel.thinking ? ` ${w.sessionModel.thinking}` : ""}${w.sessionModel.model === w.profile?.model ? "" : w.sessionModel.source === "cli" ? " (changed by you)" : " (changed in pane)"}`
    : w.sessionModel?.unknown ? " · model unknown (session too large to read)" : "";
  const failure = w.request?.error ? ` · ${w.request.error.message}` : "";
  const error = w.error ? ` · ${w.errorStage ? `${w.errorStage}: ` : ""}${w.error}${w.cleanup ? ` / ${w.cleanup}` : ""}` : "";
  const worktree = w.worktree?.state === "kept" ? ` · worktree kept (${w.worktree.reason}) ${w.worktree.path}${w.worktree.patch ? ` · patch ${w.worktree.patch}` : w.worktree.untracked ? ` · untracked ${w.worktree.untracked}` : ""}`
    : w.worktree?.state === "removed" ? ` · worktree removed${w.worktree.cached?.length || w.worktree.ignored?.length ? ` (cached: ${w.worktree.cached?.join(", ") ?? ""}${w.worktree.cached?.length && w.worktree.ignored?.length ? "; " : ""}${w.worktree.ignored?.length ? `deleted with it: ${w.worktree.ignored.join(", ")}` : ""})` : ""}` : ""
      + (w.worktree?.state !== "kept" && w.worktree?.state !== "removed" && w.worktree && (w.worktree.linked?.length || w.worktree.setup) ? ` · checkout ${w.worktree.linked?.length ? `linked from cache: ${w.worktree.linked.join(", ")}` : "fresh"}${w.worktree.setup ? ` · setup ${w.worktree.setup.exitCode === 0 ? "ok" : `exit ${w.worktree.setup.exitCode}`} ${Math.round(w.worktree.setup.durationMs / 1000)}s` : ""}` : "")
      + (w.worktree?.restored ? ` · uncommitted work restored${w.worktree.restored.reason ? ` (${w.worktree.restored.reason}; patch kept at ${w.worktree.patch})` : ""}` : "");
  return plain(`${short(w.id)} ${String(w.role ?? w.mode).padEnd(8)} ${w.status.padEnd(15)} ${where(w)}${request}${session}${failure}${error}${worktree}${w.attention ? ` · ${w.attention}` : ""}`);
}
// A row that failed says why beneath it, as `status` does: the footer sends the reader to the line above.
const group = result => result.workers.map(x => `${line(x)}${x.errorDetail ? `\n   why: ${x.errorDetail}` : ""}`).join("\n");
// Herdr could not be read: what follows is the last record on file, and the notice names why (the same bounded,
// redacted line as a worker's `why:`), so a stale answer is never mistaken for a current one.
const outage = result => result.online === false ? `Herdr unavailable${result.errorDetail ? ` (${result.errorDetail})` : ""}; showing stale records. ` : "";
export const text = (command, result, args) => {
  const w = result.worker ?? result.workers?.[0];
  switch (command) {
    case "ls": {
      // A pane that outlived its Pi still holds the parent's slot, so it stays listed.
      // A closed worker still shows while its checkout could not be removed.
      const open = result.workers.filter(x => !["closed", "gone"].includes(x.status) || x.worktree?.state === "kept");
      const shown = args.all ? result.workers : open;
      return [`${outage(result)}${open.length} open worker${open.length === 1 ? "" : "s"}${args.all ? `, ${result.workers.length} records` : ""}`, ...shown.map(line)].join("\n");
    }
    case "status": return [...(result.online === false ? [outage(result).trim()] : []), ...result.workers.map(x => `${line(x)}${x.errorDetail ? `\n   why: ${x.errorDetail}` : ""}\n   workflow ${x.workflowId}${x.request ? ` · request ${x.request.id}${x.request.source === "pane" ? " (typed in the pane)" : ""}` : ""}${x.worktree ? ` · ${x.worktree.path} @ ${x.worktree.branch}` : ""}${x.request?.reportPath ? `\n   report ${x.request.reportPath}` : ""}${x.evidence ? `\n   verified ${x.evidence.head ? short(x.evidence.head) : "head unknown"}${x.evidence.dirty ? " (dirty working tree)" : ""} · ${x.evidence.reportHash} · ${x.evidence.path}` : ""}`)].join("\n");
    case "results": {
      const head = `${outage(result)}${result.waiting} answer${result.waiting === 1 ? "" : "s"}${args.all ? " (retired workers included)" : ""}${args.verify ? `${args.worker || args.request ? "" : " waiting for you"}; --verify${result.match === false ? ": no request matches those IDs in this pane" : ""}` : " waiting for you"}`;
      const block = x => {
        const r = x.request;
        const v = r.verification;
        const paths = [r.reportPath ? `report     ${r.reportPath}` : "", r.transcriptPath ? `transcript ${r.transcriptPath}` : "",
          r.result.replyPath ? `full reply ${r.result.replyPath} (the text below is its first ${r.result.reply.length} characters)` : "",
          r.result.evidence ? `evidence   ${r.result.evidence.head ? short(r.result.evidence.head) : "head unknown"}${r.result.evidence.dirty ? " (dirty working tree)" : ""} · ${r.result.evidence.reportHash} · ${r.result.evidence.path}` : "",
          v ? `verification ${v.status} (${v.source ?? "run"})${v.reportHash ? ` · ${v.reportHash}` : ""}${v.headSha ? ` @ ${short(v.headSha)}` : ""}${v.headMatch === false ? " · HEAD differs from the request's tree at its end" : ""}` : ""].filter(Boolean).map(p => `   ${p}`);
        const progress = p => `saved progress: ${p.toolResults ?? 0} tool result(s)${p.lastAssistantText ? `\n${indent(p.lastAssistantText)}` : ""}`;
        let body = r.result.reply ? indent(r.result.reply) : `   ${r.result.status}: no reply${r.progress ? `; ${progress(r.progress)}` : ""}`;
        if (r.verify) {
          const v = r.verify;
          const where = `verify     ${v.status} from ${v.source}${v.inconclusive ? " (transcript re-read inconclusive)" : ""}${v.reason ? ` (${v.reason})` : ""} · registry ${v.registry}`;
          body = v.reply ? `   ${where}\n${indent(v.reply)}${v.unverified ? "\n   (unverified text, not an answer)" : ""}`
            : `   ${where}\n   ${v.unverifiedText ? `unverified text, not an answer:\n${indent(v.unverifiedText)}` : "no reply text on record"}`;
        }
        return [line(x), ...paths, body].filter(Boolean).join("\n");
      };
      return [head, ...result.workers.map(block)].join("\n\n");
    }
    case "reply": {
      if (result.reply) return result.truncated ? `${result.reply}\n\n(the first ${result.reply.length} characters; --full prints the whole answer)` : result.reply;
      return `No verified reply for request ${result.requestId}: ${result.status}${result.reason ? ` (${result.reason})` : ""}.${result.unverifiedText ? `\n\nUnverified text from the worker's last message, not an answer:\n${indent(result.unverifiedText)}` : ""}`;
    }
    case "review": {
      const { rows, nextCursor, sourceState } = result;
      const head = `${rows.length} request${rows.length === 1 ? "" : "s"} awaiting your verdict or judged — no verdict first, newest first; ${sourceState.reports} report${sourceState.reports === 1 ? "" : "s"}, ${sourceState.live} live request${sourceState.live === 1 ? "" : "s"}${sourceState.skipped ? `, ${sourceState.skipped} unreadable` : ""} (since ${sourceState.since})`;
      const foot = [sourceState.skipped ? `   ${sourceState.skipped} report${sourceState.skipped === 1 ? "" : "s"} could not be read and made no row` : "",
        nextCursor ? `   next page: --cursor ${nextCursor}` : ""].filter(Boolean);
      return [head, ...rows.map(row => reviewLine(row, clock)), ...foot].join("\n");
    }
    case "forget": {
      // One line per row: what was (or, under --dry-run, would be) dropped, and what was kept and why.
      // Never a reply: a forgotten answer carries its worker and request IDs, nothing of its text.
      const head = result.dryRun
        ? `Dry run: nothing written; ${result.forgotten.length} row${result.forgotten.length === 1 ? "" : "s"} would be forgotten${result.kept.length ? `, ${result.kept.length} kept` : ""}`
        : `${result.forgotten.length} row${result.forgotten.length === 1 ? "" : "s"} forgotten${result.kept.length ? `, ${result.kept.length} kept` : ""}`;
      const rows = result.forgotten.map(entry => `${result.dryRun ? "would forget" : "forget"} ${short(entry.workerId)} ${short(entry.requestId)}${entry.note ? ` · ${entry.note}` : ""}`);
      const kept = result.kept.map(entry => `keep ${short(entry.workerId)} ${short(entry.requestId)} · ${entry.reason}`);
      return [head, ...rows, ...kept].join("\n");
    }
    case "recall": {
      const head = `${line(result.worker)}\n   ${result.entryCount} conversation entries; #N is the entry number that range, expand and query take`;
      if (result.mode === "touched") {
        const list = (name, { files, more }) => files.length || more ? `   ${name} (${files.length}${more ? ` shown, ${more} more` : ""}): ${files.map(f => `${f.path} (#${f.n})`).join(", ")}` : "";
        const commits = result.commits.length ? `   Commits (${result.commits.length}): ${result.commits.map(c => `${c.hash ? `${c.hash}: ` : ""}${c.subject} (#${c.n})`).join("; ")}` : "";
        const body = [list("Modified", result.modified), list("Created", result.created), list("Read", result.read), commits].filter(Boolean);
        return [head, ...body].join("\n");
      }
      const rows = result.entries.map(e => result.mode === "expand" ? `   #${e.n} ${e.role}${e.truncated ? " (truncated)" : ""}\n${indent(e.text)}`
        : `   #${String(e.n).padEnd(6)}${e.role.padEnd(11)}${e.score !== undefined ? `${String(e.score).padEnd(7)}` : ""}${e.terms ? `[${e.terms.join(" ")}] ` : ""}${e.summary.replace(/\n/g, " ⏎ ")}`);
      const foot = [`   page ${result.page}/${result.pages} · ${result.total} entries${result.missing?.length ? ` · no entry ${result.missing.join(", ")}` : ""}`,
        result.pages > 1 ? `   next page: --page ${result.page + 1}` : ""].filter(Boolean);
      return [head, rows.join("\n"), foot.join("\n")].join("\n");
    }
    case "report": return `${w ? line(w) : short(args.ref)}\nrequest ${result.requestId}${result.phase ? ` · ${result.phase}` : ""}${result.result ? ` · ${result.result.status}${result.result.truncated ? " (truncated)" : ""}` : ""}`
      + `${result.retirement ? `\nretired by ${result.retirement.by}` : ""}\nreport ${result.reportPath}${result.transcriptPath ? `\ntranscript ${result.transcriptPath}` : ""}${result.result?.replyPath ? `\nfull reply ${result.result.replyPath}` : ""}`
      + `${result.usage ? `\nusage ${usageLine(result.usage)}` : ""}`
      + `${result.result?.reply ? `\n\n${result.result.reply}` : result.progress ? `\n\nNo final reply; saved progress: ${result.progress.toolResults ?? 0} tool result(s)${result.progress.lastAssistantText ? `\n${result.progress.lastAssistantText}` : ""}` : ""}`;
    case "trace": {
      const u = result.usage, page = result.page;
      const head = `${w ? line(w) : short(args.ref)}\n   trace request ${short(result.request.requestId)}${result.historical ? " (an earlier request; proof from its report file)" : ""}`;
      if (result.reason) return `${head}\n   not traced: ${result.reason}${result.reason === "no_proof" ? " (the request was sent before file proofs were kept)" : result.reason === "no_file" ? " (no saved Pi conversation for this worker, or not the one the proof names)" : result.reason === "busy" ? " (Pi was writing during the read; read again)" : result.reason === "lineage" ? " (the rows after the proof are not one straight branch, or the proof's bytes are gone)" : result.reason === "prompt" ? " (the first prompt after the proof is not the request's)" : ""}`;
      const rows = page.events.map(e => `   ${e.startAt ? clock(Date.parse(e.startAt)) : "--     --:--:--"} ${e.kind.padEnd(15)}${(e.role ?? "").padEnd(11)}${e.kind === "tool" ? `${e.toolName ?? ""} `.padEnd(17) : ""}${e.status.padEnd(8)}${e.endAt ? `${Math.round(e.durationMs ?? 0)} ms` : e.status === "running" ? "running" : ""}`
        + (e.kind === "compaction" ? ` · ${e.tokensBefore ?? "?"} tokens before` : e.kind === "model_change" ? ` · ${e.model ?? "unknown"}` : e.kind === "thinking_change" ? ` · ${e.thinking ?? "unknown"}` : ""));
      return [head, `   ${usageLine(u)}`, ...rows, page.next ? `   next page: --cursor ${page.next}` : "", page.truncated ? "   truncated: the read hit its budget (64 MiB or 2 s); the usage above is of what was read" : "", page.inFlight ? "   in flight: the request has not ended, or its last line is still being written" : "", `   ${page.events.length} event${page.events.length === 1 ? "" : "s"} on this page`].filter(Boolean).join("\n");
    }
    case "verdict": {
      const v = result.verdict;
      return `${line(result.worker)}\n   verdict ${v.decision}${v.note ? ` — ${v.note}` : ""} · request ${short(v.requestId)} · recorded ${clock(v.at)} (written to the report; nothing sent)`;
    }
    case "history": {
      const head = `${line(result.worker)}\n   ${result.events.length} event${result.events.length === 1 ? "" : "s"}${result.since ? ` since ${result.since}` : ""}${result.truncated ? " · transcript read was cut short" : ""}`;
      const rows = result.events.map(e => {
        const what = e.kind === "spawn" ? `spawn ${e.mode} · ${e.role}${e.branch ? ` · branch ${e.branch}` : ""}${e.profile ? ` · profile ${e.profile}` : ""}`
          : e.kind === "request" ? `request ${short(e.requestId)}${e.current ? " (current)" : ""} · ${e.phase}${e.source === "pane" ? " (typed in the pane)" : ""}${e.endedAt ? ` · ended ${clock(e.endedAt)}` : ""}${e.outcome ? ` · ${e.outcome}` : ""}${e.reason ? ` (${e.reason})` : ""}`
            + `${e.model ? ` · ${e.model}${e.thinking ? ` ${e.thinking}` : ""}` : " · model unknown"}${Number.isSafeInteger(e.compactions) ? ` · compactions ${e.compactions}` : ""}${e.retry?.phase === "attempt" ? ` · ${describeRetry(e.retry)}` : ""}${e.error ? `\n${indent(e.error.message)}` : ""}`
            + `${e.retry?.phase === "scheduled" ? `\n   ${describeRetry(e.retry)}${e.retry.stopped ? ` — stopped (${e.retry.stopped})` : e.retry.dueAt > Date.now() ? ` at ${clock(e.retry.dueAt)}` : ""}` : ""}`
            + `${e.retired ? `\n   retired by ${e.retired.by}` : ""}${e.verdict ? `\n   verdict ${e.verdict}` : ""}`
          : e.kind === "model" ? `model ${e.model ?? "unknown"}${e.by === "policy" ? " (by policy)" : e.source ? ` (${e.source})` : ""}${e.thinking ? ` · thinking ${e.thinking}` : ""}`
          : e.kind === "retry" ? `retry ${e.n} sent${e.class ? ` (${e.class})` : ""} · request ${short(e.requestId)}`
          : e.kind === "thinking" ? `thinking ${e.thinking ?? "unknown"}${e.source ? ` (${e.source})` : ""}`
          : e.kind === "verdict" ? `verdict ${e.decision} · request ${short(e.requestId)}`
          : e.kind === "forget" ? `forget by ${e.by} · request ${short(e.requestId)} · dropped from the waiting list${e.reason ? ` — ${e.reason}` : ""}`
          : e.kind === "interrupt" ? `interrupt sent · request ${short(e.requestId)}`
          : e.kind === "hold" ? e.until ? `hold until ${clock(e.until)}` : `hold ${e.mode}`
          : e.kind === "unhold" ? `unhold${e.reason ? ` (${e.reason === "result" ? "its result arrived" : e.reason})` : ""}`
          : e.kind === "handoff" ? `handed off to ${short(e.to)}`
          : e.kind === "verify" ? e.source === "attach"
            ? `verify attached · ${e.status}${e.reportHash ? ` · ${e.reportHash}` : ""}${e.head ? ` @ ${short(e.head)}` : ""}${e.reason ? ` (${e.reason})` : ""}`
            : `verify ${e.exit ?? "timed out"}${e.reportHash ? ` · ${e.reportHash}` : ""}${e.head ? ` @ ${short(e.head)}` : ""}${e.status ? ` · ${e.status}` : ""}${e.reason ? ` (${e.reason})` : ""}`
          : e.kind === "close" ? `closed${e.forced ? " (--yes)" : e.for === "retry" ? " (to relaunch for a retry)" : ""}`
          : e.kind === "restore" || e.kind === "resume" ? `${e.kind}${e.then ? ` → ${e.then}` : ""}${e.model ? ` · ${e.model}` : ""}${e.thinking ? ` · thinking ${e.thinking}` : ""}`
          : e.kind;
        return `${clock(e.at)} ${what}`;
      });
      // The handoff edges (O.7 §4) go last, one line each; the event lines above are as they were.
      const handoffs = Array.isArray(result.handoffs) ? result.handoffs : [];
      return [head, ...rows, ...(handoffs.length ? [`handoffs:`, ...handoffs.map(edge => handoffLine(edge, clock))] : [])].join("\n");
    }
    case "read": return `${line(result.worker)}\n\n${result.text || "(no visible terminal text)"}`;
    case "hold": case "unhold": return `${line(result.worker)}${result.changed ? "" : "\n(not held)"}`;
    case "verify": {
      const e = result.evidence;
      const proof = result.verification;
      // The proof bound to a request: which request, and how the report's HEAD stands against the request's tree (an unbound report's HEAD proves nothing: not said).
      const matches = !proof || proof.status === "unbound" ? "" : proof.headMatch === true ? " · HEAD matches the request's tree at its end" : proof.headMatch === false ? " · HEAD differs from the request's tree at its end" : " · the request's tree at its end is unknown";
      const bound = proof && result.request ? `\n   request ${short(result.request.requestId)}${result.request.historical ? " (an earlier request; written to its report file)" : ""} · ${proof.status} (${proof.source})${matches}` : "";
      if (args.attach) {
        const tail = e ? `\n   evidence ${e.head ? short(e.head) : "head unknown"}${e.dirty ? " (dirty working tree)" : ""} · ${e.reportHash}\n   report ${e.path}${tally(e.summary)}\n   travels with the next result and callback`
          : `\n   not evidence: ${result.reason ?? "the report did not hold"}\n   report ${result.reportPath}`;
        const request = result.request ? `\n   request ${short(result.request.requestId)}${result.request.historical ? " (an earlier request; written to its report file)" : ""} · ${proof.status} (${proof.source})${matches}` : "";
        return `${line(result.worker)}\n   verify attached · ${proof.status} · ${result.dir}${request}${tail}`;
      }
      const head = `${line(result.worker)}\n   verify exit ${result.exit ?? "unknown"}${result.timedOut ? " (timed out after 30 min)" : ""} in ${Math.round((result.durationMs ?? 0) / 1000)} s · ${result.out}`;
      return e ? `${head}\n   evidence ${e.head ? short(e.head) : "head unknown"}${e.dirty ? " (dirty working tree)" : ""} · ${e.reportHash}\n   report ${e.path}${tally(e.summary)}\n   travels with the next result and callback${bound}`
        : `${head}${bound}\n   command ${result.command}\n   no evidence: the command wrote no report.json and report.hash${result.outputTail ? `\n${indent(result.outputTail)}` : ""}`;
    }
    case "diff": return `${line(result.worker)}\n   ${result.path} @ ${result.branch} · against ${result.base}\n\n${result.text || "(clean: nothing modified or untracked)"}`;
    case "log": return `${line(result.worker)}\n   ${result.path} @ ${result.branch} · since ${result.base ?? "the beginning"}\n\n${result.text || "(no commits since then)"}`;
    case "snap": {
      const skipped = list => list?.length ? `\n   left out: ${list.slice(0, 20).map(s => `${s.path} (${s.why})`).join(", ")}${list.length > 20 ? ` and ${list.length - 20} more` : ""}` : "";
      if (result.action === "list") return [`${line(result.worker)}\n   ${result.snapshots.length} snapshot${result.snapshots.length === 1 ? "" : "s"}${result.path ? ` of ${result.path}` : " (the checkout is gone)"}`,
        ...result.snapshots.map(x => `   #${x.seq} ${clock(x.at)} ${x.commit.slice(0, 12)}${x.reason ? ` · ${x.reason}` : ""}${x.skipped.length ? ` · ${x.skipped.length} left out` : ""}`)].join("\n");
      if (result.action === "restore") return `${line(result.worker)}\n   restored snapshot #${result.restored.seq} into ${result.path} as uncommitted changes; the state before it is snapshot #${result.restored.saved.seq}`;
      const x = result.snapshot;
      return `${line(result.worker)}\n   snapshot #${x.seq} ${x.ref} · ${x.commit.slice(0, 12)}${x.reused ? " (nothing changed since this one)" : ""}${skipped(x.skipped)}`;
    }
    case "gc": {
      const head = `${result.dryRun ? "Dry run: nothing removed; " : ""}${result.workers.length} checkout${result.workers.length === 1 ? "" : "s"} of this session's workers`;
      const rows = result.workers.map(x => {
        const tail = x.state === "removed" ? `removed${x.reason ? ` (${x.reason})` : ""}${x.snapshot?.seq ? ` · snapshot #${x.snapshot.seq}` : ""}${x.cached?.length ? ` · cached ${x.cached.join(", ")}` : ""}${x.note ? ` · ${x.note}` : ""}`
          : x.state === "kept" ? `kept (${x.reason})${x.patch || x.untrackedArchive ? `\n   saved: ${[x.patch ? `patch ${x.patch}` : "", x.untrackedArchive ? `untracked ${x.untrackedArchive}` : ""].filter(Boolean).join(" · ")}` : ""}${x.modified?.length ? `\n   modified: ${x.modified.join(", ")}` : ""}${x.untracked?.length ? `\n   untracked: ${x.untracked.join(", ")}` : ""}${x.note ? `\n   ${x.note}` : ""}`
          : `${x.state}${x.note ? ` · ${x.note}` : ""}`;
        return `${short(x.workerId)} ${String(x.role).padEnd(8)} ${String(x.status).padEnd(15)} ${x.path} · ${x.branch ? `${x.branch} · ` : ""}${tail}`;
      });
      // herdgate-teams: team branches, snapshot refs, files of the gone and worktree caches (teams on only).
      const team = result.team?.error ? [`team: ${result.team.error}`] : (result.team?.items ?? []).map(x => `team ${x.action} ${x.branch ?? x.ref ?? x.path}${x.why ? ` · ${x.why}` : ""}`);
      return [head, ...rows, ...team].join("\n");
    }
    default: return `${result.workflowId ? `workflow ${short(result.workflowId)} ${result.ok ? "ok" : "FAILED"}\n` : ""}${result.worker ? line(result.worker) : group(result)}${result.reopened ? "\nReopened on its saved conversation; the brief went to it as a new request." : ""}${result.ok === false ? "\nNot done; read the line above for the reason." : ""}`;
  }
};
