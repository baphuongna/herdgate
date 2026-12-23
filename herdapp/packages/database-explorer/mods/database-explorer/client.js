import { appHome, exec, readTextFile, writeTextFile } from "herdr";

// Herdgate installs the matching executable beside the mod. Windows resolves
// the .exe suffix when starting the program; no global PATH lookup is needed.
const enginePath = () => `${appHome()}/mods/database-explorer/.runtime/herdr-db`;

// The host writes at most 1 MiB per call. Keep each part comfortably under that
// limit even for UTF-8, without splitting a surrogate pair between calls.
function displayedParts(Columns, Rows) {
  const text = JSON.stringify({ Columns, Rows });
  const parts = [];
  for (let from = 0; from < text.length;) {
    let end = Math.min(from + 128 * 1024, text.length);
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    parts.push(text.slice(from, end));
    if (parts.length > 64) throw Error("Displayed result is too large to save");
    from = end;
  }
  return parts;
}

export async function request(payload, task = {}) {
  // A private temporary directory keeps SQL and passwords out of process arguments.
  // Displayed data is staged separately, inside the destination the person chose.
  const engine = enginePath();
  const displayed = payload.Action === "export-displayed";
  const bound = payload.Action === "run-bound" || payload.Action === "export-select-bound";
  const transferring = displayed || ["export-rows", "export-columns", "save-cell", "export-select", "export-select-bound"].includes(payload.Action);
  const parts = displayed ? displayedParts(payload.Columns, payload.Rows) : null;
  if (displayed || bound) task.beforeDispatch?.();
  let created;
  const unavailable = "Database engine unavailable. Run herdgate mods install database-explorer. From a checkout, run npm run build:database-explorer first.";
  try {
    created = await exec(engine, displayed ? ["new-displayed", payload.Folder] : ["new"]);
  } catch {
    throw Error(unavailable);
  }
  if (created.code) throw Error(displayed ? (created.stderr?.trim() || "Could not stage the displayed rows") : unavailable);
  const path = created.stdout.trim();
  if (!path) throw Error("Could not create database request");
  if (displayed && !/[\\/]\.herdr-db-displayed-[^\\/]+[\\/]request$/.test(path))
    throw Error("Database engine is out of date. Rebuild from the checkout and run herdgate mods update database-explorer.");
  const text = JSON.stringify(displayed
    ? { Action: payload.Action, Format: payload.Format, DisplayedParts: parts.length }
    : payload);
  let result;
  try {
    if (bound) task.beforeDispatch?.();
    if (displayed) {
      for (const [i, chunk] of parts.entries()) {
        task.beforeDispatch?.();
        await writeTextFile(path + ".rows-" + i, chunk, null);
      }
      task.beforeDispatch?.();
    }
    await writeTextFile(path, text, null);
    task.path = path;
    if (task.cancelled) await writeTextFile(path + ".cancel", "", null);
    task.beforeDispatch?.();
    task.inFlight = true;
    const response = await exec(engine, [path], { timeout: transferring ? 125000 : 20000 });
    if (response.code) throw Error(transferring ? "Database file transfer stopped" : "Database helper stopped. Check the database before retrying a write.");
    result = JSON.parse(response.stdout);
    task.inFlight = false;
  } catch (error) {
    if (displayed) {
      // On normal exit the helper cleans its own stage; if dispatch stopped midway,
      // remove any chunks already written. An interrupted process can still leave it.
      await exec(engine, ["discard-displayed", path]).catch(() => {});
      throw error;
    }
    // The helper normally unlinks the request before processing it. If launch failed,
    // blank only our own snapshot, including a partial write. Never recreate a consumed file.
    try {
      const remaining = await readTextFile(path);
      if (remaining && text.startsWith(remaining)) await writeTextFile(path, "", remaining);
    } catch {
      throw Error("Database request failed. Check the database and temporary request file before retrying: " + path);
    }
    throw error;
  } finally {
    task.path = null;
  }
  if ((transferring || bound || ["describe-select", "statement-at", "preview-write", "count-preview"].includes(payload.Action)) &&
    result.Error === "unknown action")
    throw Error("Database engine is out of date. Rebuild from the checkout and run herdgate mods update database-explorer.");
  if (result.Error) throw Error(result.Error);
  return result;
}

// Only aggregate counters are published next to an in-flight export request.
export async function readExportProgress(task) {
  const path = task.path;
  if (!path || !task.inFlight || task.cancelled) return null;
  try {
    const state = JSON.parse(await readTextFile(path + ".progress"));
    if (task.path === path && [state?.Rows, state?.Bytes].every((n) => Number.isSafeInteger(n) && n >= 0)) return state;
  } catch {
    // The next poll can see the first report or a replaced progress snapshot.
  }
  return null;
}

// Best effort: the helper stops when it sees the file beside its request.
export function cancel(task) {
  if (!task) return;
  task.cancelled = true;
  if (task.path) writeTextFile(task.path + ".cancel", "", null).catch(() => {});
}
