import { randomUUID } from "node:crypto";
import { mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { writeReport } from "./report.mjs";
import { ensureTables, syncTurn } from "./tables.mjs";

export const databasePath = state => join(state, "workers.sqlite");
const decode = row => ({ ...row, worker: JSON.parse(row.body) });

function alive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code !== "ESRCH"; }
}

// One database per socket. Lease records serialize terminal writes per worker;
// SQLite transactions are short and never cover a Herdr call. On a crash the
// next observation clears a dead lease without redoing any possibly-sent input.
export class Store {
  // The App reads one consistent revision without taking leases or running
  // migrations. Close SQLite before waiting on Herdr or reading transcripts.
  static snapshot(file) {
    const rows = new Map();
    if (statSync(file, { throwIfNoEntry: false })) {
      const db = new DatabaseSync(file, { readOnly: true });
      try {
        db.exec("PRAGMA busy_timeout=2500");
        if (db.prepare("PRAGMA user_version").get().user_version !== 1) throw new Error("Unsupported Herdgate Agents database version");
        for (const row of db.prepare("SELECT * FROM workers").all()) rows.set(row.id, decode(row));
      } finally { db.close(); }
    }
    return {
      readOnly: true,
      rows: () => [...rows.values()],
      get(id) {
        if (!rows.has(id)) throw new Error("Unknown worker");
        return rows.get(id);
      },
    };
  }

  constructor(file, { busyTimeout = 2500 } = {}) {
    this.state = dirname(file);
    mkdirSync(this.state, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(file);
    try {
      if (!Number.isSafeInteger(busyTimeout) || busyTimeout < 0) throw new Error("Invalid Agents registry timeout");
      this.db.exec(`PRAGMA busy_timeout=${busyTimeout}`);
      const { user_version: version } = this.db.prepare("PRAGMA user_version").get();
      if (version === 0) this.transaction(() => this.db.exec(`
        CREATE TABLE IF NOT EXISTS workers (
          id TEXT PRIMARY KEY, body TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 0,
          token TEXT, holder INTEGER
        );
        PRAGMA user_version=1;
      `));
      else if (version !== 1) throw new Error("Unsupported Herdgate Agents database version");
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS placements_in_flight (tab TEXT PRIMARY KEY, holder INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS pending_inbox ON workers(json_extract(body, '$.parent.terminalId'))
          WHERE token IS NULL AND json_extract(body, '$.request.delivery.phase') = 'pending'
          AND json_type(body, '$.request.delivery.result') = 'object';
      `);
      // The team core's tables (02 §2): added beside `workers`, never a new user_version.
      ensureTables(this.db);
    } catch (error) { this.db.close(); throw error; }
  }

  close() { this.db.close(); }

  // Dual write (02 §2, M2): the turn a worker's request describes is kept in `turns` beside the
  // legacy `request` field, which stays authoritative. Read back at its revision, so an older
  // write never overwrites a newer turn. Best effort: a failure here never fails the registry
  // write it follows, and the next write of the same worker repeats it.
  syncTurn(id) {
    try {
      const row = this.db.prepare("SELECT body, rev FROM workers WHERE id=?").get(id);
      if (row) syncTurn(this.db, JSON.parse(row.body), row.rev);
    } catch { /* the turns table is a copy; the request field still holds the turn */ }
  }

  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    this.inTransaction = true;
    try {
      const value = fn();
      this.db.exec("COMMIT");
      return value;
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
    finally { this.inTransaction = false; }
  }

  // Serialize the checkpoint with the worker revision, so a stale hook
  // cannot replace newer evidence. SQLite remains authoritative for delivery.
  exportReport(worker) {
    if (!worker.request?.reportPath) return;
    try { writeReport(this.state, worker); }
    catch { console.error("herdgate agents: report checkpoint failed; evidence remains in the local registry"); }
  }

  checkpoint(worker, update, required = false) {
    if (!required && !worker.request?.reportPath) return update();
    const save = () => {
      const result = update();
      if (required) {
        if (!result.changes || !worker.request?.reportPath) throw new Error("Required report checkpoint was not recorded");
        writeReport(this.state, worker);
      } else if (result.changes) this.exportReport(worker);
      return result;
    };
    return this.inTransaction ? save() : this.transaction(save);
  }

  add(workers) {
    this.transaction(() => {
      const insert = this.db.prepare("INSERT INTO workers (id,body) VALUES (?,?)");
      for (const worker of workers) insert.run(worker.id, JSON.stringify(worker));
      for (const worker of workers) this.syncTurn(worker.id);
    });
  }

  recover(row) {
    if (row.token && alive(row.holder)) return row;
    const { worker } = row;
    const delivery = worker.request?.delivery;
    if (!row.token && !(delivery?.phase === "sending" && delivery.receiverPid && !alive(delivery.receiverPid))) return row;
    if (worker.request?.phase === "dispatching") {
      worker.request = { ...worker.request, phase: "unverified", reason: "controller_exited" };
    }
    if (delivery?.phase === "sending" && (!delivery.receiverPid || !alive(delivery.receiverPid))) {
      // Never replay, but keep the bounded reply: `status` can still show what
      // the parent may or may not have received.
      delivery.phase = "uncertain";
      delete delivery.receiverPid;
    }
    if (worker.status === "starting") worker.status = "launch_uncertain";
    if (worker.request?.retirement?.phase === "closing") worker.request.retirement.phase = "uncertain";
    const updated = this.checkpoint(worker, () => this.db.prepare("UPDATE workers SET body=?, rev=rev+1, token=NULL, holder=NULL WHERE id=? AND rev=?")
      .run(JSON.stringify(worker), row.id, row.rev));
    if (updated.changes) this.syncTurn(row.id);
    return updated.changes ? { ...row, worker, rev: row.rev + 1, token: null, holder: null } : this.get(row.id);
  }

  get(id) {
    const row = this.db.prepare("SELECT * FROM workers WHERE id=?").get(id);
    if (!row) throw new Error("Unknown worker");
    return this.recover(decode(row));
  }

  rows() { return this.db.prepare("SELECT * FROM workers").all().map(row => this.recover(decode(row))); }

  observe(before, worker, { report = true } = {}) {
    const body = JSON.stringify(worker);
    if (!before.token && body !== before.body) {
      const update = () => this.db.prepare("UPDATE workers SET body=?, rev=rev+1 WHERE id=? AND rev=? AND token IS NULL")
        .run(body, worker.id, before.rev);
      const changed = Boolean((report ? this.checkpoint(worker, update) : update()).changes);
      if (changed) this.syncTurn(worker.id);
      return changed;
    }
  }

  // Results addressed to this terminal, or to this Pi conversation when it
  // was resumed in another terminal (`session` is `{ id, path }` or absent).
  inbox(terminal, session) {
    return this.db.prepare(`SELECT * FROM workers WHERE token IS NULL
      AND (json_extract(body, '$.parent.terminalId') = ? OR json_extract(body, '$.request.delivery.session.id') = ?
        OR json_extract(body, '$.request.delivery.session.path') = ?)
      AND json_extract(body, '$.request.delivery.phase') = 'pending'
      AND json_type(body, '$.request.delivery.result') = 'object' ORDER BY rowid`)
      .all(terminal, session?.id ?? "", session?.path ?? "").map(decode);
  }

  // Open records of one parent, for the inbox to decide whether to request a
  // sweep. Whether a workflow is due is decided from this data alone.
  retireCandidates(terminal, session) {
    return this.db.prepare(`SELECT body FROM workers
      WHERE (json_extract(body, '$.parent.terminalId') = ? OR json_extract(body, '$.request.delivery.session.id') = ?
        OR json_extract(body, '$.request.delivery.session.path') = ?) AND json_extract(body, '$.status') <> 'closed'`)
      .all(terminal, session?.id ?? "", session?.path ?? "").map(row => JSON.parse(row.body));
  }

  claimReturn(row) {
    const delivery = row.worker.request.delivery;
    delivery.phase = "sending";
    delivery.receiverPid = process.pid;
    return this.observe(row, row.worker, { report: false });
  }

  finishReturn(id, requestId, phase) {
    if (phase !== "accepted" && phase !== "uncertain") throw new Error("Invalid delivery outcome");
    // The Pi receiver owns only the delivery fields. Don't overwrite a move,
    // close, or interruption recorded while the parent was processing it.
    // `accepted`: Pi recorded the callback, so remove only the delivery copy and
    // start its quiet period.
    // `uncertain`: nothing re-sends it (the inbox only offers `pending` rows),
    // and the reply stays readable in `status` for a human or the parent.
    const body = phase === "accepted"
      ? "json_set(json_remove(body, '$.request.delivery.receiverPid', '$.request.delivery.result'), '$.request.delivery.acceptedAt', ?)"
      : "json_remove(body, '$.request.delivery.receiverPid')";
    // The ACK is committed even if the file checkpoint fails. The latest
    // report is reconstructed from SQLite by the diagnostic command.
    return this.transaction(() => {
      const row = this.db.prepare(`UPDATE workers SET rev=rev+1, body=json_set(
        ${body}, '$.request.delivery.phase', ?)
        WHERE id=? AND token IS NULL AND json_extract(body, '$.request.id') = ?
        AND json_extract(body, '$.request.delivery.phase') = 'sending'
        AND json_extract(body, '$.request.delivery.receiverPid') = ? RETURNING body`).get(...(phase === "accepted" ? [Date.now()] : []), phase, id, requestId, process.pid);
      if (!row) return false;
      const worker = JSON.parse(row.body);
      this.syncTurn(id);
      this.exportReport(worker);
      return true;
    });
  }

  placeInTab(tab, fn) {
    return this.place(tab, fn, "A workflow is already being placed in this Herdr tab; no new pane was created");
  }

  placeForParent(terminal, fn) {
    return this.place(`parent:${terminal}`, fn, "This parent's worker capacity is being reserved by another operation; no new pane was created");
  }

  async place(key, fn, busy) {
    this.transaction(() => {
      const holder = this.db.prepare("SELECT holder FROM placements_in_flight WHERE tab=?").get(key)?.holder;
      if (holder && alive(holder)) throw new Error(busy);
      this.db.prepare("INSERT OR REPLACE INTO placements_in_flight (tab,holder) VALUES (?,?)").run(key, process.pid);
    });
    try { return await fn(); }
    finally { this.db.prepare("DELETE FROM placements_in_flight WHERE tab=? AND holder=?").run(key, process.pid); }
  }

  async control(id, fn) {
    const token = randomUUID();
    const { worker } = this.transaction(() => {
      const row = this.get(id);
      if (row.token) throw new Error("Worker already has a control operation in progress");
      this.db.prepare("UPDATE workers SET token=?, holder=?, rev=rev+1 WHERE id=?").run(token, process.pid, id);
      return row;
    });
    const save = (value, { requireReport = false } = {}) => {
      const body = JSON.stringify(value);
      const result = this.checkpoint(value, () => this.db.prepare("UPDATE workers SET body=?, rev=rev+1 WHERE id=? AND token=? AND body<>?")
        .run(body, id, token, body), requireReport);
      if (result.changes) this.syncTurn(id);
      return result;
    };
    try { return await fn(worker, save); }
    finally {
      this.db.prepare("UPDATE workers SET token=NULL, holder=NULL, rev=rev+1 WHERE id=? AND token=?").run(id, token);
    }
  }
}
