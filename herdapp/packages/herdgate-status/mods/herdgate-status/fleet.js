// One read of the fleet for every copy of this mod.
//
// The status bar reads the open workers; the Workers panel reads every record. Each CLI call is
// a new Node process, so automatic reads on their way are joined and a good answer is kept for
// FRESH ms. Explicit refresh (force) never reuses a read started before the click: it waits for
// that process, then starts one fresh process; simultaneous clicks share that follow-up.
//
// The two scopes have separate last-good answers. A smaller (open-only) answer cannot stand in
// for the panel's full history. A failed full read stays visible to the panel until a full read
// succeeds; a successful smaller read can still recover the status bar. Failures never satisfy a
// new read. Every observation gets a sequence number when it starts, so a slow process finishing
// late cannot overwrite or be mistaken for a newer observation.
//
// Nothing here runs a program, reads a clock or touches Herdr: `ask(all)` is the CLI and `now` the
// clock, so `fleet.test.mjs` covers the whole of it by calling it.
export const FRESH = 15_000;

// `ask(all)` answers { ok: true, value } or { ok: false, why } (a throw is taken as a failure).
// Returns { read({ all, force }), latest({ all, includeFailure }) }:
//   read     a Promise of { ok: true, value, all, at, seq } or { ok: false, why }. `all` says
//            whether the value carries every record; `seq` counts observation starts; `at` is when
//            the answer arrived.
//   latest   by default the last good answer for the scope, fresh or not. With includeFailure, the
//            newest observation of that scope, including a failure with its `seq` and `at`.
export function fleet(ask, { fresh = FRESH, now = Date.now } = {}) {
  let full = null;      // last good read of every record
  let open = null;      // last good read of the open workers only
  let failedFull = null;
  let failedOpen = null;
  let pending = null;   // the newest process on its way: { all, seq, forced, promise }
  let seq = 0;

  const answer = (entry) => ({ ok: true, value: entry.value, all: entry.all, at: entry.at, seq: entry.seq });
  const newest = (a, b) => !a ? b : !b ? a : a.seq > b.seq ? a : b;
  // The promise inside read() never sees a public failure with an old sequence attached.
  const shown = (entry) => entry.ok === false ? { ok: false, why: entry.why } : answer(entry);

  function latest({ all = false, includeFailure = false } = {}) {
    const good = all ? full : newest(full, open);
    if (includeFailure) {
      const failure = newest(failedFull, failedOpen);
      const last = newest(good ? { ...good, ok: true } : null, failure);
      if (last) return last.ok === true ? answer(last) : last;
    }
    return good ? answer(good) : null;
  }

  function start(all, forced) {
    const mine = { all, forced, seq: ++seq, promise: null };
    mine.promise = (async () => {
      let result;
      try {
        result = await ask(all);
      } catch (error) {
        result = { ok: false, why: error instanceof Error ? error.message : String(error) };
      }
      const at = now();
      // A failure is shared by scope. A newer success that covers it clears it; an older or
      // narrower success does not.
      const refuse = why => {
        const failed = { ok: false, why, seq: mine.seq, at };
        if (all) { if (!failedFull || failedFull.seq < mine.seq) failedFull = failed; }
        else if (!failedOpen || failedOpen.seq < mine.seq) failedOpen = failed;
        return failed;
      };
      if (result?.ok !== true) return refuse(result?.why ?? "No answer from herdgate");
      if (result.value?.online === false) return refuse("Herdr TUI is offline. Start it and refresh.");
      const rows = result.value?.workers;
      if (!Array.isArray(rows) || rows.some(w => typeof w?.id !== "string")) {
        return refuse("Invalid worker list. Check the herdgate version.");
      }
      const entry = { ok: true, at, all, value: result.value, seq: mine.seq };
      if (all) {
        if (!full || full.seq < mine.seq) full = entry;
        if (failedFull && failedFull.seq < mine.seq) failedFull = null;
        if (failedOpen && failedOpen.seq < mine.seq) failedOpen = null;
      } else {
        if (!open || open.seq < mine.seq) open = entry;
        if (failedOpen && failedOpen.seq < mine.seq) failedOpen = null;
      }
      return entry;
    })().finally(() => { if (pending === mine) pending = null; });
    pending = mine;
    return mine.promise;
  }

  async function read({ all = false, force = false } = {}) {
    const reuse = !force;
    const before = seq;   // every flight numbered above this started after this call
    for (;;) {
      if (pending) {
        const flight = pending;
        const joined = await flight.promise;
        // A forced read joins a process started after the click or one another refresh already
        // started. Progress from before the click is waited out, then a fresh process runs.
        if (force && !(joined.seq > before || flight.forced)) continue;
        // A read of the open workers cannot answer the panel's request for every record.
        if (all && joined.ok === true && !joined.all) continue;
        const seen = latest({ all, includeFailure: true });
        if (seen && seen.seq >= joined.seq) return shown(seen);
        return shown(joined);
      }
      if (reuse) {
        const seen = latest({ all, includeFailure: true });
        if (seen?.ok === true && now() - seen.at < fresh) return answer(seen);
        // A failure is never reused as a fresh answer: retry now; the UI spaces retries out.
      }
      const own = await start(all, force);
      const seen = latest({ all, includeFailure: true });
      if (seen && seen.seq >= own.seq) return shown(seen);
      return shown(own);
    }
  }

  return { read, latest };
}
