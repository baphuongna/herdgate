// One read of the fleet for every copy of this mod.
//
// The status bar reads `herdgate agents ls` for the open workers; the Workers panel reads the
// same command with `-a` for every record. Each call is a new Node process, so two timers must not
// start two of them for the same records: a read already on its way is joined, and a good answer
// is kept for FRESH ms and reused. A read of every record also answers a caller that asked only
// for the open ones — the CLI's own rule for what `ls` names without `-a` is in `wire.js`
// (`openOnly`), applied by gate-cli.js when it hands the answer over; the other way round does
// not. A failed read is not kept, so the next ask tries again.
//
// Nothing here runs a program, reads a clock or touches Herdr: `ask(all)` is the CLI and `now` the
// clock, so `fleet.test.mjs` covers the whole of it by calling it.
export const FRESH = 15_000;

// `ask(all)` answers { ok: true, value } or { ok: false, why } (a throw is taken as a failure).
// Returns { read({ all, force }), latest({ all }) }:
//   read     a Promise of { ok: true, value, all, at, seq } or { ok: false, why }. `all` says
//            whether the value carries every record; `seq` counts good answers so a caller can
//            tell a newer one without comparing objects; `at` is when it was read.
//   latest   the last good answer, fresh or not, that covers `all` — null before one exists or
//            when only the open workers were read and every record is asked for.
export function fleet(ask, { fresh = FRESH, now = Date.now } = {}) {
  let last = null;     // { at, all, value, seq }: the last good answer
  let pending = null;  // { all, promise }: the read on its way
  let seq = 0;

  const answer = (entry) => ({ ok: true, value: entry.value, all: entry.all, at: entry.at, seq: entry.seq });

  function start(all) {
    const mine = { all, promise: null };
    mine.promise = (async () => {
      let result;
      try {
        result = await ask(all);
      } catch (error) {
        result = { ok: false, why: error instanceof Error ? error.message : String(error) };
      }
      if (result?.ok !== true) return result;
      last = { at: now(), all, value: result.value, seq: ++seq };
      return answer(last);
    })().finally(() => { if (pending === mine) pending = null; });
    pending = mine;
    return mine.promise;
  }

  async function read({ all = false, force = false } = {}) {
    const reuse = !force;   // force: the person asked for a read now — `last` is not an answer
    for (;;) {
      if (reuse && last && (last.all || !all) && now() - last.at < fresh) return answer(last);
      if (pending) {
        const asked = pending.all;
        const joined = await pending.promise;
        if (!all || asked || joined.ok !== true) return joined;
        continue;   // the read joined carried the open workers only; every record is asked for now
      }
      return start(all);
    }
  }

  function latest({ all = false } = {}) {
    if (!last || (!last.all && all)) return null;
    return answer(last);
  }

  return { read, latest };
}
