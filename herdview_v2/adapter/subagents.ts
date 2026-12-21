/*
 * Herdgate Agents trong adapter (blueprint §13.9, đợt 5): đọc và điều khiển subagent của Herdr này
 * qua chính code của bản plugin `dev.herdgate.agents` đang bật — y như panel người vận hành
 * (`server/index.mjs panel`): `controller(herdr, store, dirs, selection)` không giới hạn theo terminal cha.
 *
 * Vì sao gọi code plugin mà không tự đọc SQLite: registry, khóa worker (`store.control`), kiểm tra
 * an toàn trước khi đóng pane, luật request mới… đều nằm trong plugin. Viết lại ở đây sẽ lệch ngay
 * khi plugin đổi. Bản được import là bản Herdr đang bật (`herdr plugin list`), giống CLI `herdgate
 * agents`, không phải bản trong checkout này.
 *
 * Ví dụ một lượt: device gửi rpc tui `agents.close {id:"3f2a91c1", yes:false}`
 *   → parseSubagentCall (kiểm tham số) → nạp plugin → mở Store → control.run("close", "3f2a91c1")
 *   → plugin tự kiểm Pi rảnh, không focus… rồi đóng pane → { ok: true }.
 */
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import {
  parseSubagentCall, toReviewPage, stripControls, SubagentParamError, toRunTrace, toSubagent, toSubagentDelegated, toSubagentDone, toSubagentHandoffs, toSubagentHistory, toSubagentList, type SubagentList, toSubagentRecall, toSubagentReply, toSubagentReport, toSubagentResults, toSubagentScreen, toSubagentView,
  type DelegateParent, type SubagentCall,
} from "../src/lib/protocol/subagents.ts";
import { AdapterError } from "./types.ts";

const exec = promisify(execFile);
const PLUGIN_ID = "dev.herdgate.agents";
/** Thông điệp lỗi của plugin viết cho terminal; cắt ngắn trước khi tới thiết bị. */
const MESSAGE_MAX = 300;

/** Phần plugin mà adapter dùng (plugin/agents/server/*.mjs). Kiểu tối thiểu: plugin là JS. */
interface PluginControl {
  status(ref?: string): Promise<unknown>;
  run(command: string, ref: string, value?: unknown, options?: Record<string, unknown>): Promise<unknown>;
  report(ref: string, requestId?: string): Promise<unknown>;
  history(ref: string, options?: Record<string, unknown>): Promise<unknown>;
  /** O.7 §3 (Agents ≥ 0.12): vắng ở bundle cũ — phát hiện trước khi gọi. Tên trong plugin là `trace` (CLI `agents trace`);
   *  RPC phía Herdview vẫn là `agents.timeline`. Một bản đã gọi `control.timeline` (tên chưa từng tồn tại) và RPC hỏng trên máy thật. */
  trace?(ref: string, options?: { requestId?: string; cursor?: string; limit?: number }): Promise<unknown>;
  /** O9-2 (Agents ≥ 0.14): chỉ mục duyệt theo host — vắng ở bundle cũ, nói thiếu tính năng thay vì TypeError. */
  reviewIndex?(options?: { cursor?: string; limit?: number }): Promise<unknown>;
  /** O9-5 (Agents ≥ 0.13): chỉ mục mốc của host — cùng luật: vắng thì nói thiếu, không trả trang rỗng. */
  milestoneIndex?(): unknown;
  /** Ticket 21 (Batch 3): các lệnh cha Pi — vắng ở bundle cũ thì `subagents_unavailable`. */
  start?(mode: string, text: string, options?: Record<string, unknown>): Promise<unknown>;
  results?(options?: { all?: boolean; verify?: boolean; worker?: string; request?: string }): Promise<unknown>;
  reply?(ref: string, requestId?: string, options?: { full?: boolean }): Promise<unknown>;
  recall?(ref: string, options?: Record<string, unknown>): Promise<unknown>;
  verdict?(ref: string, value: string, options?: { requestId?: string }): Promise<unknown>;
  view?(command: string, ref: string, options?: { stat?: boolean; base?: string; n?: number }): Promise<unknown>;
  verify?(ref: string, command?: string[], options?: { attach?: string; request?: string }): Promise<unknown>;
  forget?(ref: string, options?: { requestId?: string; note?: string; dryRun?: boolean }): Promise<unknown>;
}
interface PluginStore { close(): void }
export interface PluginModules {
  client(env: NodeJS.ProcessEnv): unknown;
  paths(herdr: unknown, env: NodeJS.ProcessEnv): Promise<{ config: string; state: string }>;
  Store: new (file: string) => PluginStore;
  databasePath(state: string): string;
  controller(herdr: unknown, store: PluginStore, dirs: { config: string; state: string }, selection: Record<string, unknown>): PluginControl;
}
export type LoadPlugin = (env: NodeJS.ProcessEnv) => Promise<PluginModules>;

export interface SubagentsOptions {
  /** Socket của Herdr TUI mà backend này nói chuyện (cùng session với registry). */
  socketPath: string | null;
  /** Lệnh `herdr` (HERDVIEW_HERDR_BIN); mặc định tìm trên PATH. */
  herdrBin?: string;
  /** Môi trường gốc; mặc định process.env. */
  env?: NodeJS.ProcessEnv;
  /** Thay cách nạp plugin (test). */
  load?: LoadPlugin;
  log?: (line: string) => void;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const messageOf = (error: unknown): string => stripControls(error instanceof Error ? error.message : String(error)).slice(0, MESSAGE_MAX);

/** Thư mục của bản plugin Herdr đang bật, hỏi đúng session qua socket. */
export async function pluginRoot(env: NodeJS.ProcessEnv): Promise<string> {
  const bin = env["HERDR_BIN_PATH"] || "herdr";
  let raw: string;
  try {
    ({ stdout: raw } = await exec(bin, ["plugin", "list", "--plugin", PLUGIN_ID, "--json"], { env, encoding: "utf8", timeout: 5_000, windowsHide: true }));
  } catch {
    throw new AdapterError("subagents_unavailable", "Herdr did not list its plugins");
  }
  let plugins: unknown;
  try { plugins = (JSON.parse(raw) as { result?: { plugins?: unknown } }).result?.plugins; } catch { /* không lộ output thô */ }
  const found = Array.isArray(plugins) ? plugins.find((item) => isRecord(item) && item["plugin_id"] === PLUGIN_ID && item["enabled"] === true) : undefined;
  if (!isRecord(found)) throw new AdapterError("subagents_unavailable", "Herdgate Agents is not installed and enabled in this Herdr");
  const root = found["plugin_root"];
  if (typeof root !== "string" || !isAbsolute(root)) throw new AdapterError("subagents_unavailable", "Herdgate Agents has no plugin root");
  return root;
}

/** Nạp mặc định: các module của bản đang bật, nhớ theo thư mục (cài lại plugin đổi thư mục thì nạp lại). */
const loaded = new Map<string, Promise<PluginModules>>();
export const loadInstalledPlugin: LoadPlugin = async (env) => {
  const root = await pluginRoot(env);
  let modules = loaded.get(root);
  if (!modules) {
    const file = (name: string) => pathToFileURL(join(root, "server", name)).href;
    modules = Promise.all([import(file("herdr.mjs")), import(file("state.mjs")), import(file("control.mjs"))])
      .then(([herdr, state, control]) => ({ client: herdr.client, paths: herdr.paths, Store: state.Store, databasePath: state.databasePath, controller: control.controller }) as PluginModules);
    modules.catch(() => loaded.delete(root));
    loaded.set(root, modules);
  }
  try {
    return await modules;
  } catch {
    throw new AdapterError("subagents_unavailable", "Could not load the installed Herdgate Agents plugin");
  }
};

/** Môi trường plugin cần: đúng socket của session; không mang dấu "đang chạy như plugin". */
export function pluginEnv(base: NodeJS.ProcessEnv, socketPath: string, herdrBin?: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base, HERDR_SOCKET_PATH: socketPath };
  if (herdrBin) env["HERDR_BIN_PATH"] = herdrBin;
  // Plugin coi HERDR_PLUGIN_ID + HERDR_ENV là "được Herdr chạy hộ" và tin thư mục state được tiêm;
  // adapter không phải plugin, nên luôn đi đường tra `plugin config-dir` như CLI.
  delete env["HERDR_PLUGIN_ID"];
  delete env["HERDR_PLUGIN_STATE_DIR"];
  delete env["HERDR_PLUGIN_CONFIG_DIR"];
  return env;
}

/** Spec 2026-12-19-herdview-v2-performance 02: một trang `agents.list` chứa vừa một frame (256 KiB), chừa chỗ cho phong bì. */
export const LIST_PAGE_BYTES = 192 * 1024;
/** Ảnh giữ bao lâu cho các trang sau trang đầu; con trỏ già hơn bị từ chối. */
export const LIST_KEEP_MS = 30_000;
/** Bao nhiêu ảnh cùng lúc: hai màn hình đọc cùng lúc không cướp phần còn lại của nhau. */
const LIST_SNAPSHOTS = 4;

interface ListSnapshot { id: string; at: number; online: boolean; workers: SubagentList["workers"]; revision: string }

/** Ticket 06: bản sửa đổi của một lần đọc — 20 hex đầu của sha1 trên workers đã tuần tự hoá và cờ online. */
const revisionOf = (list: SubagentList): string =>
  createHash("sha1").update(`${JSON.stringify(list.workers)}|${list.online}`).digest("hex").slice(0, 20);

/**
 * Chia `agents.list` thành trang. Đo trên live 2026-12-19: 311 worker, 302.186 byte, bị từ chối `frame_too_large`
 * từ 16/12. Trang đầu của một lần đọc gọi `read` một lần và giữ ảnh; các trang sau cắt từ ảnh đó, nên không trộn hai
 * câu trả lời và không hỏi plugin lần hai. Ticket 06: nếu `known` khớp bản sửa đổi vừa đọc thì trả lời ngắn gọn
 * `unchanged` và không giữ ảnh nào.
 */
export function createListPager({ now = Date.now, pageBytes = LIST_PAGE_BYTES }: { now?: () => number; pageBytes?: number } = {}) {
  const snapshots = new Map<string, ListSnapshot>();
  const expired = (): AdapterError => new AdapterError("cursor_expired", "The rest of that list is gone; ask for the list again");
  return {
    /** Một trang. `cursor` rỗng mở một ảnh mới; con trỏ khác tiếp tục ảnh mà nó gọi tên. */
    async page({ cursor, known }: { cursor: string; known?: string }, read: () => Promise<SubagentList>): Promise<SubagentList> {
      let snapshot: ListSnapshot;
      let from = 0;
      if (cursor === "") {
        const list = await read();
        const revision = revisionOf(list);
        if (known !== undefined && known === revision) return { online: list.online, workers: [], unchanged: true };
        for (const [id, kept] of snapshots) if (now() - kept.at > LIST_KEEP_MS) snapshots.delete(id);
        if (snapshots.size >= LIST_SNAPSHOTS) snapshots.delete(snapshots.keys().next().value!);
        snapshot = { id: randomUUID().replace(/-/g, ""), at: now(), online: list.online, workers: list.workers, revision };
        snapshots.set(snapshot.id, snapshot);
      } else {
        const cut = cursor.lastIndexOf(":");
        const found = cut > 0 ? snapshots.get(cursor.slice(0, cut)) : undefined;
        from = Number(cursor.slice(cut + 1));
        if (!found || now() - found.at > LIST_KEEP_MS || from >= found.workers.length) throw expired();
        snapshot = found;
      }
      const workers: SubagentList["workers"] = [];
      let bytes = 2;
      for (let at = from; at < snapshot.workers.length; at++) {
        const size = Buffer.byteLength(JSON.stringify(snapshot.workers[at])) + 1;
        // A worker bigger than a page travels alone (the bridge then says it is too large); a page is never empty.
        if (workers.length > 0 && bytes + size > pageBytes) return { online: snapshot.online, workers, next: `${snapshot.id}:${at}`, revision: snapshot.revision };
        workers.push(snapshot.workers[at]);
        bytes += size;
      }
      snapshots.delete(snapshot.id);
      return { online: snapshot.online, workers, revision: snapshot.revision };
    },
  };
}

/** Một lệnh đã kiểm tham số → lời gọi plugin → kết quả đã lọc. */
async function dispatch(control: PluginControl, call: SubagentCall, pager: ReturnType<typeof createListPager>): Promise<unknown> {
  const done = (result: unknown) => ({ ok: !(isRecord(result) && result["ok"] === false), worker: isRecord(result) ? toSubagent(result["worker"]) : null });
  const missing = (what: string): AdapterError => new AdapterError("subagents_unavailable", `The installed Herdgate Agents plugin has no ${what} yet: install the new bundle (herdgate agents install)`);
  switch (call.method) {
    case "agents.list": {
      const read = async (): Promise<SubagentList> => toSubagentList(await control.status());
      // Không có `cursor`: client từ trước khi chia trang — một frame như cũ (bridge từ chối nếu quá lớn). Có: theo trang.
      return call.cursor === undefined ? read() : pager.page({ cursor: call.cursor, ...(call.known !== undefined ? { known: call.known } : {}) }, read);
    }
    case "agents.report": return toSubagentReport(await control.report(call.id, call.requestId));
    case "agents.history": { const history = await control.history(call.id); return { events: toSubagentHistory(history), handoffs: toSubagentHandoffs(history) }; }
    case "agents.timeline": {
      // A bundle from before traces has no `timeline`: said as a missing feature, never thrown as a TypeError.
      if (typeof control.trace !== "function") throw new AdapterError("subagents_unavailable", "The installed Herdgate Agents plugin has no trace yet: install the new bundle (herdgate agents install)");
      return toRunTrace(await control.trace(call.id, { ...(call.requestId !== undefined ? { requestId: call.requestId } : {}), ...(call.cursor !== undefined ? { cursor: call.cursor } : {}), ...(call.limit !== undefined ? { limit: call.limit } : {}) }));
    }
    case "agents.review": {
      // A bundle from before the review index has no `reviewIndex`: the same said-not-thrown law.
      if (typeof control.reviewIndex !== "function") throw new AdapterError("subagents_unavailable", "The installed Herdgate Agents plugin has no review index yet: install the new bundle (herdgate agents install)");
      return toReviewPage(await control.reviewIndex({ ...(call.cursor !== undefined ? { cursor: call.cursor } : {}), ...(call.limit !== undefined ? { limit: call.limit } : {}) }));
    }
    case "agents.read": return { text: toSubagentScreen(await control.run("read", call.id)) };
    case "agents.send": return done(await control.run("send", call.id, call.text, { replace: call.replace }));
    case "agents.interrupt": return done(await control.run("interrupt", call.id));
    case "agents.close": return done(await control.run("close", call.id, undefined, { yes: call.yes }));
    case "agents.hold": return done(await control.run("hold", call.id, undefined, { args: call.mode === "until" ? ["until", call.until] : [call.mode] }));
    case "agents.unhold": return done(await control.run("unhold", call.id));
    case "agents.results": {
      if (typeof control.results !== "function") throw missing("results");
      return toSubagentResults(await control.results({ all: call.all, verify: call.verify, ...(call.id ? { worker: call.id } : {}) }));
    }
    case "agents.reply": {
      if (typeof control.reply !== "function") throw missing("reply");
      return toSubagentReply(await control.reply(call.id, call.requestId, { full: call.full }));
    }
    case "agents.recall": {
      if (typeof control.recall !== "function") throw missing("recall");
      const { mode, ...rest } = call;
      return toSubagentRecall(await control.recall(call.id, { mode, ...rest }));
    }
    case "agents.view": {
      if (typeof control.view !== "function") throw missing("diff/log");
      return toSubagentView(await control.view(call.view, call.id, { stat: call.stat, ...(call.base ? { base: call.base } : {}), ...(call.n ? { n: call.n } : {}) }), call.view);
    }
    case "agents.verdict": {
      if (typeof control.verdict !== "function") throw missing("verdict");
      return toSubagentDone(await control.verdict(call.id, `${call.decision} — ${call.note}`, { ...(call.requestId ? { requestId: call.requestId } : {}) }));
    }
    case "agents.forget": {
      if (typeof control.forget !== "function") throw missing("forget");
      return toSubagentDone(await control.forget(call.id, { ...(call.requestId ? { requestId: call.requestId } : {}), ...(call.note ? { note: call.note } : {}), dryRun: call.dryRun }));
    }
    case "agents.retire": return toSubagentDone(await control.run("retire", call.id, call.requestId));
    case "agents.verify": {
      if (typeof control.verify !== "function") throw missing("verify");
      return toSubagentDone(await control.verify(call.id, call.command ?? [], { ...(call.attach ? { attach: call.attach } : {}), ...(call.requestId ? { request: call.requestId } : {}) }));
    }
    case "agents.delegate": {
      if (typeof control.start !== "function") throw missing("start");
      return toSubagentDelegated(await control.start(call.mode, call.text, {
        ...(call.model ? { model: call.model } : {}), ...(call.thinking ? { thinking: call.thinking } : {}),
        ...(call.branch ? { branch: call.branch } : {}), ...(call.base ? { base: call.base } : {}),
        ...(call.setup ? { setup: call.setup } : {}), ...(call.space ? { space: true } : {}), ...(call.keep ? { keep: true } : {}),
      }));
    }
  }
}

/** `selection` của controller: pane cha của `agents.delegate` (4 id Herdr), còn `{}` cho mọi lệnh khác (toàn máy, như panel người vận hành). */
const selectionOf = (call: SubagentCall): Record<string, unknown> => {
  if (call.method !== "agents.delegate") return {};
  const parent: DelegateParent = call.parent;
  return { pane: parent.pane, workspace: parent.workspace, terminal: parent.terminal, tab: parent.tab };
};

export function createSubagents({ socketPath, herdrBin, env = process.env, load = loadInstalledPlugin, log = () => {} }: SubagentsOptions) {
  // Một lời gọi một lúc: registry là SQLite có khóa riêng, nhưng mỗi lời gọi còn chạy vài lệnh
  // `herdr`; xếp hàng giữ tải nhẹ khi nhiều thiết bị cùng mở màn Subagents.
  let queue: Promise<unknown> = Promise.resolve();
  /** Nạp bản plugin đang bật, mở registry, chạy `use`, rồi đóng — phần chung của mọi lệnh. */
  async function withControl<T>(use: (control: PluginControl) => T | Promise<T>, selection: Record<string, unknown> = {}): Promise<T> {
    if (!socketPath) throw new AdapterError("subagents_unavailable", "No Herdr TUI socket");
    const scoped = pluginEnv(env, socketPath, herdrBin);
    const plugin = await load(scoped);
    const herdr = plugin.client(scoped);
    let dirs: { config: string; state: string };
    try {
      dirs = await plugin.paths(herdr, scoped);
    } catch (error) {
      log(`subagents paths: ${messageOf(error)}`);
      throw new AdapterError("subagents_unavailable", "Herdgate Agents has no state for this Herdr session yet");
    }
    const store = new plugin.Store(plugin.databasePath(dirs.state));
    try {
      return await use(plugin.controller(herdr, store, dirs, selection));
    } finally {
      store.close();
    }
  }
  const pager = createListPager();
  const run = (call: SubagentCall): Promise<unknown> => withControl((control) => dispatch(control, call, pager), selectionOf(call));
  /** Xếp hàng một lượt đọc và biến lỗi lạ thành câu từ chối có code, như `call`. */
  async function queued<T>(what: string, run: () => Promise<T>): Promise<T> {
    const next = queue.then(run);
    queue = next.catch(() => undefined);
    try {
      return await next;
    } catch (error) {
      if (error instanceof AdapterError) throw error;
      log(`subagents ${what}: ${messageOf(error)}`);
      throw new AdapterError("subagents_refused", messageOf(error));
    }
  }
  return {
    /** Gọi một lệnh `agents.*`. Lỗi luôn là AdapterError có code: invalid_params / subagents_unavailable / subagents_refused. */
    async call(method: string, params: unknown): Promise<unknown> {
      let call: SubagentCall;
      try {
        call = parseSubagentCall(method, params);
      } catch (error) {
        if (error instanceof SubagentParamError) throw new AdapterError(error.code, error.message);
        throw error;
      }
      return queued(method, () => run(call));
    },
    /**
     * Chỉ mục mốc của host (O9-5): đọc qua chính code plugin đang bật, trên cùng hàng đợi với `agents.*`
     * (registry là SQLite một khoá). Bundle cũ không có `milestoneIndex` → `subagents_unavailable`, nói
     * thiếu tính năng, KHÔNG trả một trang rỗng — một chỉ mục rỗng là câu "máy này không có mốc nào",
     * khác hẳn câu "bản plugin này chưa đếm được".
     */
    async milestoneIndex(): Promise<unknown> {
      return queued("milestoneIndex", () => withControl((control) => {
        if (typeof control.milestoneIndex !== "function") {
          throw new AdapterError("subagents_unavailable", "The installed Herdgate Agents plugin has no milestone index yet: install the new bundle (herdgate agents install)");
        }
        return control.milestoneIndex();
      }));
    },
  };
}
