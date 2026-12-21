import { test } from "node:test";
import assert from "node:assert/strict";
import { LIST_MAX_PAGES, MAX_POLL_MS, POLL_MS, createSubagentListStore, readWholeList } from "../src/ui/agents/subagent-poller.ts";
import type { SubagentList } from "../src/lib/protocol/subagents.ts";

/* A clock the test moves: timers sit in a queue until the test advances time to them. */
function clock() {
  let now = 0;
  const queue: Array<{ at: number; fn: () => void }> = [];
  const timers = {
    set(fn: () => void, ms: number): unknown { const handle = { at: now + ms, fn }; queue.push(handle); return handle; },
    clear(handle: unknown): void { const at = queue.indexOf(handle as never); if (at >= 0) queue.splice(at, 1); },
  };
  const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise<void>((done) => setImmediate(done)); };
  return {
    timers,
    settle,
    /** How long until the next automatic ask, or null when none is armed. */
    nextDelay: (): number | null => (queue.length ? Math.min(...queue.map((entry) => entry.at)) - now : null),
    /** Advance `ms`; every timer due in that window fires, in order, and its ask settles. */
    async advance(ms: number): Promise<void> {
      const end = now + ms;
      for (;;) {
        queue.sort((a, b) => a.at - b.at);
        const next = queue[0];
        if (!next || next.at > end) break;
        now = next.at;
        queue.shift();
        next.fn();
        await settle();
      }
      now = end;
    },
  };
}

const list = (n = 1): SubagentList => ({ online: true, workers: Array.from({ length: n }, (_, i) => ({ id: `w${i}` }) as SubagentList["workers"][number]) });
const error = (code: string) => Object.assign(new Error(`refused: ${code}`), { code });

function fixture(read: (known?: string) => Promise<SubagentList>, visible = () => true) {
  const time = clock();
  const shown: unknown[] = [];
  const store = createSubagentListStore(read, time.timers, visible, () => () => {});
  return { time, shown, store, mount: () => store.attach(() => shown.push(store.get())) };
}

test("two screens mounted ask for the list once per tick, and nobody mounted asks nothing", async () => {
  let asks = 0;
  const { time, store, mount } = fixture(async () => { asks++; return list(); });
  const first = mount();
  const second = mount();
  await time.settle();
  assert.equal(asks, 1, "one ask starts both screens");
  assert.deepEqual([store.get().phase, time.nextDelay()], ["ready", POLL_MS]);
  await time.advance(POLL_MS);
  await time.advance(POLL_MS);
  assert.equal(asks, 3, "one ask per POLL_MS, not one per screen");
  second();
  await time.advance(POLL_MS);
  assert.equal(asks, 4, "one screen left: still one ask per tick");
  first();
  assert.equal(time.nextDelay(), null, "nobody mounted: no ask is armed");
  await time.advance(POLL_MS * 10);
  assert.equal(asks, 4);
});

test("an ask that is already going is shared, not repeated", async () => {
  let asks = 0;
  let release: (value: SubagentList) => void = () => {};
  const { store, mount } = fixture(() => { asks++; return new Promise<SubagentList>((resolve) => { release = resolve; }); });
  mount();
  await Promise.resolve();
  const again = store.refresh();
  const third = store.refresh();
  assert.equal(asks, 1);
  release(list());
  await Promise.all([again, third]);
  assert.equal(asks, 1);
  assert.equal(store.get().phase, "ready");
});

test("after a failed ask the cadence backs off: 10, 20, 40, 60, 60 seconds", async () => {
  let asks = 0;
  const { time, store, mount } = fixture(async () => { asks++; throw error("frame_too_large"); });
  mount();
  await time.settle();
  assert.deepEqual([store.get(), time.nextDelay()], [{ phase: "error", message: "refused: frame_too_large" }, 10_000]);
  for (const wait of [20_000, 40_000, 60_000, 60_000]) {
    await time.advance(time.nextDelay() ?? 0);
    assert.equal(time.nextDelay(), wait, `the wait after ${asks} failures`);
  }
  assert.equal(asks, 5, "the first read and four more");
});

test("a success puts the cadence back to POLL_MS", async () => {
  let asks = 0;
  const { time, mount } = fixture(async () => { asks++; if (asks <= 3) throw error("socket"); return list(); });
  mount();
  await time.settle();
  await time.advance(10_000);
  await time.advance(20_000);
  await time.advance(40_000);
  assert.equal(asks, 4);
  assert.equal(time.nextDelay(), POLL_MS);
  assert.equal(MAX_POLL_MS, 60_000);
});

test("the state says whether the plugin is missing or something else failed", async () => {
  let answer: Promise<SubagentList> = Promise.reject(error("subagents_unavailable"));
  const { time, store, mount } = fixture(() => answer);
  mount();
  await time.settle();
  assert.deepEqual(store.get(), { phase: "unavailable" });
  answer = Promise.reject(new Error("the socket closed"));
  await time.advance(time.nextDelay() ?? 0);
  assert.deepEqual(store.get(), { phase: "error", message: "the socket closed" });
  answer = Promise.resolve(list(3));
  await time.advance(time.nextDelay() ?? 0);
  assert.deepEqual([store.get().phase, (store.get() as { list: SubagentList }).list.workers.length], ["ready", 3]);
});

test("refresh with nobody mounted reads nothing; mounted, it reads at once and restarts the cadence", async () => {
  let asks = 0;
  const { time, store, mount } = fixture(async () => { asks++; return list(); });
  await store.refresh();
  assert.equal(asks, 0);
  mount();
  await time.settle();
  assert.equal(time.nextDelay(), POLL_MS);
  await time.advance(3_000);
  await store.refresh();
  assert.equal(asks, 2);
  assert.equal(time.nextDelay(), POLL_MS, "counted again from the manual read");
});

test("a hidden tab gets no tick, and is asked again once it is seen", async () => {
  let asks = 0;
  let shown = false;
  const { time, mount } = fixture(async () => { asks++; return list(); }, () => shown);
  mount();
  await time.settle();
  assert.equal(asks, 1, "mounting reads once, as before, hidden or not");
  await time.advance(POLL_MS);
  await time.advance(POLL_MS);
  assert.equal(asks, 1, "hidden: the ticks read nothing");
  shown = true;
  await time.advance(POLL_MS);
  assert.equal(asks, 2);
});

/* Spec 2026-12-19-herdview-v2-performance 02: the list comes in pages; a read is whole or it has failed. */
const paged = (pages: Array<{ workers: number; next?: string }>, fail?: Map<string, Error>) => {
  const asked: string[] = [];
  const rpc = async (params: { cursor: string }): Promise<unknown> => {
    asked.push(params.cursor);
    const refusal = fail?.get(params.cursor);
    if (refusal) { fail!.delete(params.cursor); throw refusal; } // refuses once
    const page = pages[Math.min(asked.length - 1, pages.length - 1)];
    return { online: true, workers: Array.from({ length: page.workers }, (_, i) => ({ id: `${String(asked.length).padStart(4, "0")}${String(i).padStart(4, "0")}`, role: "advisor" })), ...(page.next ? { next: page.next } : {}) };
  };
  return { asked, rpc };
};

test("a list that comes in three pages is read whole: three asks, one answer", async () => {
  const { asked, rpc } = paged([{ workers: 2, next: "aaaaaaaa:2" }, { workers: 2, next: "aaaaaaaa:4" }, { workers: 1 }]);
  const list = await readWholeList(rpc);
  assert.deepEqual(asked, ["", "aaaaaaaa:2", "aaaaaaaa:4"]);
  assert.deepEqual([list.online, list.workers.length, "next" in list], [true, 5, false]);
});

test("a page that fails fails the read: no partial list, and the next read starts from the first page", async () => {
  const { asked, rpc } = paged([{ workers: 2, next: "bbbbbbbb:2" }, { workers: 2 }], new Map([["bbbbbbbb:2", error("cursor_expired")]]));
  await assert.rejects(readWholeList(rpc), { code: "cursor_expired" });
  assert.deepEqual(asked, ["", "bbbbbbbb:2"]);
  asked.length = 0;
  const list = await readWholeList(rpc);
  assert.deepEqual([asked[0], list.workers.length], ["", 4]);
});

test("a list whose pages never end is refused as a failed read", async () => {
  let n = 0;
  const rpc = async (): Promise<unknown> => ({ online: true, workers: [{ id: n.toString(16).padStart(8, "0"), role: "advisor" }], next: `cccccccc:${++n}` });
  await assert.rejects(readWholeList(rpc), /did not end/);
  assert.equal(n, LIST_MAX_PAGES);
});

test("through the store: the screens see the whole list once the last page is in", async () => {
  const { rpc } = paged([{ workers: 2, next: "dddddddd:2" }, { workers: 1 }]);
  const { time, store, mount } = fixture(() => readWholeList(rpc));
  mount();
  await time.settle();
  assert.equal((store.get() as { list: SubagentList }).list.workers.length, 3);
});

test("readWholeList sends known on the first page only and returns the unchanged verdict", async () => {
  const revision = "0123456789abcdef0123";
  const asked: Array<{ cursor: string; known?: string }> = [];
  const rpc = async (params: { cursor: string; known?: string }): Promise<unknown> => {
    asked.push(params);
    if (params.known === revision) return { online: true, workers: [], unchanged: true };
    if (params.cursor === "") return { online: true, workers: [{ id: "ab12", role: "advisor" }], next: "aaaaaaaa:1", revision };
    return { online: true, workers: [{ id: "cd34", role: "advisor" }], revision };
  };
  const full = await readWholeList(rpc, "0123456789abcdef9999");
  assert.deepEqual(asked, [{ cursor: "", known: "0123456789abcdef9999" }, { cursor: "aaaaaaaa:1" }]);
  assert.equal(full.revision, revision);
  assert.equal(full.workers.length, 2);
  asked.length = 0;
  const unchanged = await readWholeList(rpc, revision);
  assert.deepEqual(unchanged, { online: true, workers: [], unchanged: true });
  assert.deepEqual(asked, [{ cursor: "", known: revision }]);
});

test("through the store: unchanged keeps the list and wakes no screen; a change and a failure steer known", async () => {
  const rev1 = "11111111111111111111";
  const rev2 = "22222222222222222222";
  const asked: Array<{ cursor: string; known?: string }> = [];
  let revision = rev1;
  let workers = [{ id: "ab12", role: "advisor" }];
  let fail = false;
  const rpc = async (params: { cursor: string; known?: string }): Promise<unknown> => {
    asked.push(params);
    if (fail) { fail = false; throw error("frame_too_large"); }
    if (params.known === revision) return { online: true, workers: [], unchanged: true };
    return { online: true, workers, revision };
  };
  const { time, shown, store, mount } = fixture((known) => readWholeList(rpc, known));
  mount();
  await time.settle();
  assert.equal((store.get() as { list: SubagentList }).list.revision, rev1);
  assert.equal(shown.length, 1);
  assert.deepEqual(asked[0], { cursor: "" });

  await time.advance(POLL_MS);
  assert.deepEqual(asked[1], { cursor: "", known: rev1 });
  assert.equal(shown.length, 1, "unchanged wakes no screen");
  assert.equal((store.get() as { list: SubagentList }).list.workers[0]!.id, "ab12", "the list is kept");

  revision = rev2;
  workers = [{ id: "cd34", role: "advisor" }];
  await time.advance(POLL_MS);
  assert.deepEqual(asked[2], { cursor: "", known: rev1 });
  assert.equal((store.get() as { list: SubagentList }).list.revision, rev2);
  assert.equal((store.get() as { list: SubagentList }).list.workers[0]!.id, "cd34");
  assert.equal(shown.length, 2);

  await time.advance(POLL_MS);
  assert.deepEqual(asked[3], { cursor: "", known: rev2 }, "the next read carries the new revision");
  assert.equal(shown.length, 2);

  fail = true;
  await time.advance(POLL_MS);
  assert.equal(store.get().phase, "error");
  assert.deepEqual(asked[4], { cursor: "", known: rev2 });
  await time.advance(10_000);
  assert.deepEqual(asked[5], { cursor: "" }, "a failed read sends no known next time");
  assert.equal((store.get() as { list: SubagentList }).list.revision, rev2, "the full read re-establishes the revision");
  await time.advance(POLL_MS);
  assert.deepEqual(asked[6], { cursor: "", known: rev2 });
});
