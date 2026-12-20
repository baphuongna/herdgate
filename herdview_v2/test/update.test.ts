// Ticket 11: the update that never arrived. A waiting worker must be told to take over without a button press.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isSafeToReload,
  TERMINAL_QUIET_MS,
  UPDATE_POLL_MS,
  watchForUpdate,
  type ContainerLike,
  type RegistrationLike,
  type UpdateEnv,
  type WorkerLike,
} from "../src/app/providers/update.ts";

class FakeWorker implements WorkerLike {
  state = "installing";
  readonly posted: unknown[] = [];
  readonly #listeners: Array<() => void> = [];
  postMessage(message: unknown): void { this.posted.push(message); }
  addEventListener(_type: "statechange", listener: () => void): void { this.#listeners.push(listener); }
  become(state: string): void { this.state = state; for (const listener of this.#listeners) listener(); }
}

class FakeRegistration implements RegistrationLike {
  waiting: WorkerLike | null = null;
  installing: WorkerLike | null = null;
  updates = 0;
  readonly #listeners: Array<() => void> = [];
  addEventListener(_type: "updatefound", listener: () => void): void { this.#listeners.push(listener); }
  update(): Promise<unknown> { this.updates += 1; return Promise.resolve(); }
  /** A deploy lands: the browser finds a new worker and starts installing it. */
  found(worker: FakeWorker): void { this.installing = worker; for (const listener of this.#listeners) listener(); }
}

class FakeContainer implements ContainerLike {
  controller: unknown;
  readonly registration = new FakeRegistration();
  readonly #listeners: Array<() => void> = [];
  constructor(controller: unknown) { this.controller = controller; }
  register(): Promise<RegistrationLike> { return Promise.resolve(this.registration); }
  addEventListener(_type: "controllerchange", listener: () => void): void { this.#listeners.push(listener); }
  /** The new worker took control. */
  swap(): void { this.controller = {}; for (const listener of this.#listeners) listener(); }
}

interface Harness {
  env: UpdateEnv;
  container: FakeContainer;
  reloads: number[];
  draft: { value: boolean };
  keyAgo: { value: number };
  hide(): void;
  show(): void;
  tick(): void;
  states: boolean[];
}

function harness(controller: unknown = {}): Harness {
  const container = new FakeContainer(controller);
  const reloads: number[] = [];
  const draft = { value: false };
  const keyAgo = { value: Infinity };
  const hidden = new Set<() => void>();
  const visible = new Set<() => void>();
  const ticks = new Set<() => void>();
  const states: boolean[] = [];
  const env: UpdateEnv = {
    container,
    activity: { hasUnsentDraft: () => draft.value, msSinceTerminalKey: () => keyAgo.value },
    reload: () => { reloads.push(1); },
    onHidden: (listener) => { hidden.add(listener); return () => hidden.delete(listener); },
    onVisible: (listener) => { visible.add(listener); return () => visible.delete(listener); },
    setInterval: (listener) => { ticks.add(listener); return () => ticks.delete(listener); },
    onState: (state) => { states.push(state.ready); },
  };
  return {
    env, container, reloads, draft, keyAgo, states,
    hide: () => { for (const listener of [...hidden]) listener(); },
    show: () => { for (const listener of [...visible]) listener(); },
    tick: () => { for (const listener of [...ticks]) listener(); },
  };
}

/** The v1 wire, verbatim in behaviour (v1's herdview/src/components/BackLayers.tsx `installShell`, gone with v1): it only REPORTS an update. */
async function v1InstallShell(container: ContainerLike, onUpdate: (ready: boolean) => void): Promise<void> {
  const registration = await container.register("/sw.js", { scope: "/", updateViaCache: "none" });
  onUpdate(registration.waiting !== null);
  registration.addEventListener("updatefound", () => {
    const installing = registration.installing;
    installing?.addEventListener("statechange", () => {
      if (installing.state === "installed" && container.controller) onUpdate(true);
    });
  });
  container.addEventListener("controllerchange", () => onUpdate(false));
}

test("the bug: the v1 wire reports an installed worker but never tells it to take over, so it waits for a button", async () => {
  const { container } = harness();
  const reported: boolean[] = [];
  await v1InstallShell(container, (ready) => reported.push(ready));
  const worker = new FakeWorker();
  container.registration.found(worker);
  worker.become("installed");
  assert.deepEqual(reported, [false, true], "it knew an update was ready");
  assert.deepEqual(worker.posted, [], "and did nothing: the worker would wait in `waiting` indefinitely");
});

test("the fix, tab open BEFORE the deploy: a worker that installs later is told to take over with no press", async () => {
  const h = harness();
  await watchForUpdate(h.env);
  const worker = new FakeWorker();
  h.container.registration.found(worker);
  assert.deepEqual(worker.posted, [], "still installing: nothing to say yet");
  worker.become("installed");
  assert.deepEqual(worker.posted, [{ type: "hv-skip-waiting" }]);
});

test("the fix, tab opened AFTER the deploy: a worker already waiting is told at boot", async () => {
  const h = harness();
  const waiting = new FakeWorker();
  waiting.state = "installed";
  h.container.registration.waiting = waiting;
  await watchForUpdate(h.env);
  assert.deepEqual(waiting.posted, [{ type: "hv-skip-waiting" }]);
});

test("a worker installed while another is installing at boot is followed to `installed`", async () => {
  const h = harness();
  const installing = new FakeWorker();
  h.container.registration.installing = installing;
  await watchForUpdate(h.env);
  installing.become("installed");
  assert.deepEqual(installing.posted, [{ type: "hv-skip-waiting" }]);
});

test("a first install (no controller yet) is not an update: nothing is posted and nothing reloads", async () => {
  const h = harness(null);
  await watchForUpdate(h.env);
  const worker = new FakeWorker();
  h.container.registration.found(worker);
  worker.become("installed");
  assert.deepEqual(worker.posted, []);
  h.container.swap(); // the first claim
  h.hide();
  assert.equal(h.reloads.length, 0);
});

test("the new worker taking control does not reload while the page is visible and idle; it waits for a safe moment", async () => {
  const h = harness();
  await watchForUpdate(h.env);
  h.container.swap();
  assert.equal(h.reloads.length, 0, "a visible page is not reloaded under someone's fingers; it keeps working on the old chunks");
  h.hide();
  assert.equal(h.reloads.length, 1, "the next time it is hidden is the safe moment");
});

test("a route change is also a safe moment", async () => {
  const h = harness();
  const controller = await watchForUpdate(h.env);
  h.container.swap();
  controller.routeChanged();
  assert.equal(h.reloads.length, 1);
});

test("an unsent draft holds the reload through hide and route changes; once sent, the next trigger reloads", async () => {
  const h = harness();
  const controller = await watchForUpdate(h.env);
  h.draft.value = true;
  h.container.swap();
  h.hide();
  controller.routeChanged();
  assert.equal(h.reloads.length, 0, "the draft is kept");
  h.draft.value = false;
  controller.routeChanged();
  assert.equal(h.reloads.length, 1);
  h.hide();
  controller.routeChanged();
  assert.equal(h.reloads.length, 1, "reloads once");
});

test("a key that reached a terminal a moment ago holds the reload; after the quiet window it goes", async () => {
  const h = harness();
  const controller = await watchForUpdate(h.env);
  h.keyAgo.value = 1_000;
  h.container.swap();
  assert.equal(h.reloads.length, 0);
  h.keyAgo.value = TERMINAL_QUIET_MS;
  h.hide();
  assert.equal(h.reloads.length, 1);
  void controller;
});

test("isSafeToReload is the draft and key rule and nothing else", () => {
  const activity = (draft: boolean, ago: number) => ({ hasUnsentDraft: () => draft, msSinceTerminalKey: () => ago });
  assert.equal(isSafeToReload(activity(false, Infinity)), true);
  assert.equal(isSafeToReload(activity(true, Infinity)), false);
  assert.equal(isSafeToReload(activity(false, TERMINAL_QUIET_MS - 1)), false);
  assert.equal(isSafeToReload(activity(false, TERMINAL_QUIET_MS)), true);
});

test("the button skips the wait for a safe moment, even with a draft", async () => {
  const h = harness();
  const controller = await watchForUpdate(h.env);
  const waiting = new FakeWorker();
  waiting.state = "installed";
  h.container.registration.waiting = waiting;
  h.draft.value = true;
  controller.updateNow();
  assert.deepEqual(waiting.posted, [{ type: "hv-skip-waiting" }]);
  h.container.swap();
  assert.equal(h.reloads.length, 1, "the person asked for it");
});

test("the page asks the browser to look for a worker: at boot, when it becomes visible, and on the timer", async () => {
  const h = harness();
  await watchForUpdate(h.env);
  assert.equal(h.container.registration.updates, 1, "at boot");
  h.show();
  h.tick();
  assert.equal(h.container.registration.updates, 3);
  assert.ok(UPDATE_POLL_MS >= 60_000, "a poll, not a hammer");
});

test("state: the page hears that an update is ready (for the button) when a worker is told to take over", async () => {
  const h = harness();
  await watchForUpdate(h.env);
  const worker = new FakeWorker();
  h.container.registration.found(worker);
  worker.become("installed");
  assert.deepEqual(h.states, [true]);
});

test("stop removes the listeners it added", async () => {
  const h = harness();
  const controller = await watchForUpdate(h.env);
  controller.stop();
  h.show();
  h.tick();
  assert.equal(h.container.registration.updates, 1, "only the boot check");
});
